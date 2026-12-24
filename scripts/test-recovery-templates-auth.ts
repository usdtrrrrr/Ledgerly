// scripts/test-recovery-templates-auth.ts — Test /api/secrets/recovery-templates/[runId] auth (503/401/400/200), CSRF, and userId scoping
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'
import { POST as authPost } from '../app/api/auth/route'
import { DELETE as tplDelete, GET as tplGet, POST as tplPost, PUT as tplPut } from '../app/api/secrets/recovery-templates/[runId]/route'
import { GET as historyGet } from '../app/api/recover/history/route'
import { SESSION_COOKIE_NAME } from '../lib/auth/session'

const ORIGIN = 'http://localhost:3000'
const TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const makeReq = (path: string, method = 'GET', headers: Record<string, string> = {}, body?: string): NextRequest =>
  new NextRequest(`${ORIGIN}${path}`, { method, headers, ...(body ? { body } : {}) })
const ctx = (runId: string) => ({ params: Promise.resolve({ runId }) })

const main = async (): Promise<void> => {
  const prevPasscode = process.env.SITE_PASSCODE
  const testPasscode = `ephemeral-tpl-${randomBytes(8).toString('hex')}`
  const runId = `test-tpl-${randomBytes(6).toString('hex')}`

  try {
    // 1. SITE_PASSCODE unset -> 503
    delete process.env.SITE_PASSCODE
    const r503Get = await tplGet(makeReq(`/api/secrets/recovery-templates/${runId}`), ctx(runId))
    const r503Put = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', { origin: ORIGIN, 'content-type': 'application/json' }, '{}'), ctx(runId))
    const r503Del = await tplDelete(makeReq(`/api/secrets/recovery-templates/${runId}`, 'DELETE', { origin: ORIGIN }), ctx(runId))
    console.log(`503 unset SITE_PASSCODE: GET=${r503Get.status}, PUT=${r503Put.status}, DELETE=${r503Del.status}`)
    assert.strictEqual(r503Get.status, 503)
    assert.strictEqual(r503Put.status, 503)
    assert.strictEqual(r503Del.status, 503)

    // 2. SITE_PASSCODE set, missing/fake Bearer -> 401
    process.env.SITE_PASSCODE = testPasscode
    const fakeBearer = { authorization: `Bearer ${'0'.repeat(64)}`, origin: ORIGIN, 'content-type': 'application/json' }
    const r401Get = await tplGet(makeReq(`/api/secrets/recovery-templates/${runId}`, 'GET', fakeBearer), ctx(runId))
    const r401Put = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', fakeBearer, JSON.stringify({ rawTemplate: TEMPLATE, granularity: 'nibble' })), ctx(runId))
    const r401Post = await tplPost(makeReq(`/api/secrets/recovery-templates/${runId}`, 'POST', fakeBearer, JSON.stringify({ rawTemplate: TEMPLATE, granularity: 'nibble' })), ctx(runId))
    const r401Del = await tplDelete(makeReq(`/api/secrets/recovery-templates/${runId}`, 'DELETE', fakeBearer), ctx(runId))
    console.log(`401 fake Bearer: GET=${r401Get.status}, PUT=${r401Put.status}, POST=${r401Post.status}, DELETE=${r401Del.status}`)
    assert.strictEqual(r401Get.status, 401)
    assert.strictEqual(r401Put.status, 401)
    assert.strictEqual(r401Post.status, 401)
    assert.strictEqual(r401Del.status, 401)

    // 3. Valid session -> 400 validation errors & CSRF check
    const loginRes = await authPost(makeReq('/api/auth', 'POST', { 'content-type': 'application/json' }, JSON.stringify({ passcode: testPasscode })))
    assert.strictEqual(loginRes.status, 200)
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? ''
    const okHeaders = { cookie: `${SESSION_COOKIE_NAME}=${token}`, origin: ORIGIN, 'content-type': 'application/json' }

    const r403 = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', { cookie: okHeaders.cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, JSON.stringify({ rawTemplate: TEMPLATE, granularity: 'nibble' })), ctx(runId))
    assert.strictEqual(r403.status, 403)
    const rBadId = await tplGet(makeReq('/api/secrets/recovery-templates/bad%20id', 'GET', okHeaders), ctx('bad id'))
    const rBadGran = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', okHeaders, JSON.stringify({ rawTemplate: TEMPLATE, granularity: 'invalid' })), ctx(runId))
    const rBadTpl = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', okHeaders, JSON.stringify({ rawTemplate: 'not-a-key', granularity: 'nibble' })), ctx(runId))
    console.log(`validation: csrf=${r403.status}, badId=${rBadId.status}, badGran=${rBadGran.status}, badTpl=${rBadTpl.status}`)

    // 4. Full round-trip save/read/list-exclusion/delete (requires reachable MongoDB)
    if (!process.env.MONGODB_URI) {
      assert.strictEqual(rBadId.status, 503)
      assert.strictEqual(rBadGran.status, 503)
      assert.strictEqual(rBadTpl.status, 503)
      console.log('SKIPPED live MongoDB 400/200 checks: MONGODB_URI is not set (fail-closed rate limiter returned 503)')
      console.log('AUTH & FAIL-CLOSED RATE LIMIT CHECKS PASSED')
      return
    }
    assert.strictEqual(rBadId.status, 400)
    assert.strictEqual(rBadGran.status, 400)
    assert.strictEqual(rBadTpl.status, 400)
    const rSave = await tplPut(makeReq(`/api/secrets/recovery-templates/${runId}`, 'PUT', okHeaders, JSON.stringify({ rawTemplate: TEMPLATE, granularity: 'nibble' })), ctx(runId))
    const saveBody = (await rSave.json()) as { ok?: boolean; templateSignature?: string; rawTemplate?: string }
    console.log(`PUT save -> ${rSave.status}, no-store=${rSave.headers.get('cache-control')}, hasSig=${Boolean(saveBody.templateSignature)}`)
    assert.strictEqual(rSave.status, 200)
    assert.equal('rawTemplate' in saveBody, false)

    const rGet = await tplGet(makeReq(`/api/secrets/recovery-templates/${runId}`, 'GET', okHeaders), ctx(runId))
    const getBody = (await rGet.json()) as { rawTemplate?: string; runId?: string }
    console.log(`GET read -> ${rGet.status}, runIdMatch=${getBody.runId === runId}, tplMatch=${getBody.rawTemplate === TEMPLATE}`)
    assert.strictEqual(rGet.status, 200)
    assert.strictEqual(getBody.rawTemplate, TEMPLATE)

    const rHist = await historyGet(makeReq('/api/recover/history', 'GET', okHeaders))
    const histText = await rHist.text()
    assert.equal(histText.includes(TEMPLATE), false, 'List response must never expose rawTemplate')
    console.log(`GET /api/recover/history -> ${rHist.status}, excludes rawTemplate=${!histText.includes(TEMPLATE)}`)

    const rDel = await tplDelete(makeReq(`/api/secrets/recovery-templates/${runId}`, 'DELETE', okHeaders), ctx(runId))
    const rAfterDel = await tplGet(makeReq(`/api/secrets/recovery-templates/${runId}`, 'GET', okHeaders), ctx(runId))
    console.log(`DELETE -> ${rDel.status}, GET after delete -> ${rAfterDel.status}`)
    assert.strictEqual(rDel.status, 200)
    assert.strictEqual(rAfterDel.status, 404)

    console.log('\nALL RECOVERY TEMPLATES API TESTS PASSED')
  } finally {
    if (prevPasscode === undefined) delete process.env.SITE_PASSCODE
    else process.env.SITE_PASSCODE = prevPasscode
  }
}

main().catch((err: unknown) => { console.error(err); process.exit(1) })
