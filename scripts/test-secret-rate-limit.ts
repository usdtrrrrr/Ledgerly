// scripts/test-secret-rate-limit.ts — Bun tests for fail-closed checkSecretRateLimit (allowed, rate-limited, MongoDB failure) across all callers
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'

type MockMode = 'ok' | 'connect-fail' | 'update-fail' | 'null-doc' | 'custom-count'

let mockMode: MockMode = 'ok'
let customCountValue: unknown = undefined
let counts = new Map<string, number>()

const mockGetRateLimitsCollection = async () => {
  if (mockMode === 'connect-fail') {
    throw new Error('ECONNREFUSED mongodb://hidden-host:27017')
  }
  return {
    findOneAndUpdate: async (filter: { key?: string }) => {
      if (mockMode === 'update-fail') {
        throw new Error('MongoServerSelectionError: topology closed')
      }
      if (mockMode === 'null-doc') return null
      if (mockMode === 'custom-count') return { key: filter.key ?? '', count: customCountValue }
      const key = filter.key ?? ''
      const next = (counts.get(key) ?? 0) + 1
      counts.set(key, next)
      return { key, count: next }
    },
  }
}

const loadBunMockModule = async (): Promise<(id: string, factory: () => Record<string, unknown>) => void> => {
  const specifier: string = 'bun:test'
  const mod: unknown = await import(specifier)
  if (!mod || typeof mod !== 'object') throw new Error('bun:test module unavailable')
  const mockObj: unknown = Reflect.get(mod, 'mock')
  if (!mockObj || (typeof mockObj !== 'function' && typeof mockObj !== 'object')) throw new Error('bun:test mock unavailable')
  const mockModule: unknown = Reflect.get(mockObj, 'module')
  if (typeof mockModule !== 'function') throw new Error('bun:test mock.module unavailable')
  return (id, factory) => { Reflect.apply(mockModule, mockObj, [id, factory]) }
}

const mockModule = await loadBunMockModule()
mockModule('@/lib/db/mongo', () => ({
  getRateLimitsCollection: mockGetRateLimitsCollection,
  getMongoDb: async () => { throw new Error('Unexpected getMongoDb call in rate-limit test') },
  getMongoClient: async () => { throw new Error('Unexpected getMongoClient call in rate-limit test') },
}))

const { POST: authPost } = await import('../app/api/auth/route')
const { POST: secretsPost } = await import('../app/api/secrets/route')
const { POST: secretsBulkPost } = await import('../app/api/secrets/bulk/route')
const { POST: secretsBatchPost } = await import('../app/api/secrets/batch/route')
const { GET: secretIdGet, PATCH: secretIdPatch } = await import('../app/api/secrets/[id]/route')
const { GET: tplGet, PUT: tplPut } = await import('../app/api/secrets/recovery-templates/[runId]/route')
const { GET: blkGet, POST: blkPost } = await import('../app/api/secrets/recovery-blocks/[runId]/route')
const { POST: plansPost } = await import('../app/api/vanity/plans/route')
const { checkSecretRateLimit, createRateLimitRejectionResponse } = await import('../lib/auth/secret-auth')
const { SESSION_COOKIE_NAME } = await import('../lib/auth/session')

const ORIGIN = 'http://localhost:3000'
const NO_STORE = 'no-store, max-age=0'

const makeReq = (path: string, method: string, headers: Record<string, string>, body?: string): NextRequest =>
  new NextRequest(`${ORIGIN}${path}`, { method, headers, ...(body !== undefined ? { body } : {}) })

const readJsonRecord = async (res: Response): Promise<Record<string, unknown>> => {
  const parsed: unknown = await res.json()
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected JSON object response')
  }
  return Object.fromEntries(Object.entries(parsed))
}

const main = async (): Promise<void> => {
  const prevPasscode = process.env.SITE_PASSCODE
  const testPasscode = `ephemeral-rl-${randomBytes(8).toString('hex')}`
  process.env.SITE_PASSCODE = testPasscode

  try {
    // 1. Direct unit checks for checkSecretRateLimit
    counts = new Map()
    mockMode = 'ok'
    const ip = '198.51.100.10'
    const r1 = await checkSecretRateLimit(ip, 2)
    const r2 = await checkSecretRateLimit(ip, 2)
    const r3 = await checkSecretRateLimit(ip, 2)
    console.log(`unit ok/boundary/limited: r1=${r1}, r2=${r2}, r3=${r3}`)
    assert.strictEqual(r1, 'allowed')
    assert.strictEqual(r2, 'allowed')
    assert.strictEqual(r3, 'limited')

    mockMode = 'connect-fail'
    const rConnect = await checkSecretRateLimit(ip, 2)
    mockMode = 'update-fail'
    const rUpdate = await checkSecretRateLimit(ip, 2)
    mockMode = 'null-doc'
    const rNull = await checkSecretRateLimit(ip, 2)
    console.log(`unit failures: connect=${rConnect}, update=${rUpdate}, nullDoc=${rNull}`)
    assert.strictEqual(rConnect, 'unavailable')
    assert.strictEqual(rUpdate, 'unavailable')
    assert.strictEqual(rNull, 'unavailable')

    mockMode = 'custom-count'
    const invalidCounts: Array<[string, unknown]> = [
      ['NaN', Number.NaN], ['Infinity', Number.POSITIVE_INFINITY], ['-Infinity', Number.NEGATIVE_INFINITY],
      ['0', 0], ['-1', -1], ['1.5', 1.5], ['"1"', '1'], ['undefined', undefined], ['null', null],
    ]
    const invalidResults: string[] = []
    for (const [label, value] of invalidCounts) {
      customCountValue = value
      const res = await checkSecretRateLimit(ip, 2)
      assert.strictEqual(res, 'unavailable', `invalid count ${label} must return unavailable`)
      invalidResults.push(`${label}=${res}`)
    }
    console.log(`unit invalid counts: ${invalidResults.join(', ')}`)

    // 2. Helper contract checks
    const resp429 = createRateLimitRejectionResponse('limited')
    const resp429Ok = createRateLimitRejectionResponse('limited', { includeOkFalse: true })
    const resp503 = createRateLimitRejectionResponse('unavailable', { headers: { 'Cache-Control': NO_STORE } })
    const resp503Ok = createRateLimitRejectionResponse('unavailable', { includeOkFalse: true })
    assert.strictEqual(resp429.status, 429)
    assert.deepStrictEqual(await readJsonRecord(resp429), { error: 'Rate limit exceeded' })
    assert.strictEqual(resp429Ok.status, 429)
    assert.deepStrictEqual(await readJsonRecord(resp429Ok), { ok: false, error: 'Rate limit exceeded' })
    assert.strictEqual(resp503.status, 503)
    assert.strictEqual(resp503.headers.get('cache-control'), NO_STORE)
    assert.deepStrictEqual(await readJsonRecord(resp503), { error: 'Rate limiter unavailable' })
    assert.strictEqual(resp503Ok.status, 503)
    assert.deepStrictEqual(await readJsonRecord(resp503Ok), { ok: false, error: 'Rate limiter unavailable' })
    console.log('helper responses: 429/503 envelopes and headers verified')

    // 3. Authenticated route-level checks across all 7 callers (10 handlers)
    const loginRes = await authPost(makeReq('/api/auth', 'POST', { 'content-type': 'application/json' }, JSON.stringify({ passcode: testPasscode })))
    assert.strictEqual(loginRes.status, 200)
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? ''
    assert.strictEqual(token.length, 64)

    const authHeaders = {
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
      origin: ORIGIN,
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.42',
    }
    const idCtx = { params: Promise.resolve({ id: 'w-test-1' }) }
    const runCtx = { params: Promise.resolve({ runId: 'run-test-1' }) }

    const handlers: Array<{
      name: string
      limit: number
      expectOkFalse?: boolean
      expectNoStore?: boolean
      call: () => Promise<Response>
    }> = [
      { name: 'POST /api/secrets', limit: 60, call: () => secretsPost(makeReq('/api/secrets', 'POST', authHeaders, 'null')) },
      { name: 'POST /api/secrets/bulk', limit: 120, call: () => secretsBulkPost(makeReq('/api/secrets/bulk', 'POST', authHeaders, 'null')) },
      { name: 'POST /api/secrets/batch', limit: 120, call: () => secretsBatchPost(makeReq('/api/secrets/batch', 'POST', authHeaders, 'null')) },
      { name: 'GET /api/secrets/[id]', limit: 60, call: () => secretIdGet(makeReq('/api/secrets/w-test-1', 'GET', { ...authHeaders, 'x-forwarded-for': '203.0.113.43' }), idCtx) },
      { name: 'PATCH /api/secrets/[id]', limit: 30, call: () => secretIdPatch(makeReq('/api/secrets/w-test-1', 'PATCH', { ...authHeaders, 'x-forwarded-for': '203.0.113.44' }, 'null'), idCtx) },
      { name: 'GET /api/secrets/recovery-templates/[runId]', limit: 60, expectNoStore: true, call: () => tplGet(makeReq('/api/secrets/recovery-templates/run-test-1', 'GET', { ...authHeaders, 'x-forwarded-for': '203.0.113.45' }), runCtx) },
      { name: 'PUT /api/secrets/recovery-templates/[runId]', limit: 60, expectNoStore: true, call: () => tplPut(makeReq('/api/secrets/recovery-templates/run-test-1', 'PUT', { ...authHeaders, 'x-forwarded-for': '203.0.113.46' }, 'null'), runCtx) },
      { name: 'GET /api/secrets/recovery-blocks/[runId]', limit: 120, expectNoStore: true, call: () => blkGet(makeReq('/api/secrets/recovery-blocks/run-test-1', 'GET', { ...authHeaders, 'x-forwarded-for': '203.0.113.47' }), runCtx) },
      { name: 'POST /api/secrets/recovery-blocks/[runId]', limit: 180, expectNoStore: true, call: () => blkPost(makeReq('/api/secrets/recovery-blocks/run-test-1', 'POST', { ...authHeaders, 'x-forwarded-for': '203.0.113.48' }, 'null'), runCtx) },
      { name: 'POST /api/vanity/plans', limit: 60, expectOkFalse: true, call: () => plansPost(makeReq('/api/vanity/plans', 'POST', { ...authHeaders, 'x-forwarded-for': '203.0.113.49' }, 'null')) },
    ]

    for (const h of handlers) {
      counts = new Map()
      mockMode = 'connect-fail'
      const res503 = await h.call()
      const body503 = await readJsonRecord(res503)
      assert.strictEqual(res503.status, 503, `${h.name} DB failure must return 503`)
      assert.strictEqual(body503.error, 'Rate limiter unavailable', `${h.name} 503 error mismatch`)
      assert.strictEqual(JSON.stringify(body503).includes('ECONNREFUSED'), false, `${h.name} must not leak DB error`)
      if (h.expectOkFalse) assert.strictEqual(body503.ok, false)
      if (h.expectNoStore) assert.strictEqual(res503.headers.get('cache-control'), NO_STORE)

      // Seed count at limit - 1 so next call is allowed (at exact limit), then following call is 429
      mockMode = 'ok'
      const minute = Math.floor(Date.now() / 60000)
      const handlerIp = h.name.includes('secrets/bulk') || h.name.includes('secrets/batch') || h.name === 'POST /api/secrets'
        ? '203.0.113.42'
        : h.name === 'GET /api/secrets/[id]' ? '203.0.113.43'
        : h.name === 'PATCH /api/secrets/[id]' ? '203.0.113.44'
        : h.name === 'GET /api/secrets/recovery-templates/[runId]' ? '203.0.113.45'
        : h.name === 'PUT /api/secrets/recovery-templates/[runId]' ? '203.0.113.46'
        : h.name === 'GET /api/secrets/recovery-blocks/[runId]' ? '203.0.113.47'
        : h.name === 'POST /api/secrets/recovery-blocks/[runId]' ? '203.0.113.48'
        : '203.0.113.49'
      counts.set(`secret_rl:${handlerIp}:${minute}`, h.limit - 1)

      const resAllowed = await h.call()
      assert.notStrictEqual(resAllowed.status, 429, `${h.name} at limit=${h.limit} must be allowed`)
      assert.notStrictEqual(resAllowed.status, 503, `${h.name} at limit=${h.limit} must be allowed`)

      const res429 = await h.call()
      const body429 = await readJsonRecord(res429)
      assert.strictEqual(res429.status, 429, `${h.name} at limit+1 must return 429`)
      assert.strictEqual(body429.error, 'Rate limit exceeded', `${h.name} 429 error mismatch`)
      if (h.expectOkFalse) assert.strictEqual(body429.ok, false)
      if (h.expectNoStore) assert.strictEqual(res429.headers.get('cache-control'), NO_STORE)

      console.log(`${h.name} (limit=${h.limit}): dbFail=503, atLimit=${resAllowed.status}, overLimit=429`)
    }

    console.log('\nALL SECRET RATE LIMIT TESTS PASSED')
  } finally {
    if (prevPasscode === undefined) delete process.env.SITE_PASSCODE
    else process.env.SITE_PASSCODE = prevPasscode
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
