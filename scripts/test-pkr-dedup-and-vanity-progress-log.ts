// scripts/test-pkr-dedup-and-vanity-progress-log.ts — Proves PKR recovery_blocks dedup, Vanity isolation/auth, cumulative logging, and zero keys/s overhead
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { POST as authPost } from '../app/api/auth/route'
import { GET as progressGet, POST as progressPost } from '../app/api/vanity/progress/route'
import { SESSION_COOKIE_NAME } from '../lib/auth/session'
import { createRecoveryBlocksService, RECOVERY_BLOCK_SIZE } from '../lib/db/recovery-blocks-db'
import {
  createVanityProgressLogService,
  type VanityProgressLogCollectionLike,
  type VanityProgressLogDocument,
} from '../lib/db/vanity-progress-log-db'
import {
  createRecoveryBlockClient,
  startPartialKeyRecoveryPool,
  type PartialKeyRecoveryWorkerMessage,
} from '../lib/partial-key-recovery'
import { compileVanityConfig, createVanityStepper } from '../lib/vanity'
import {
  createVanityProgressReporter,
  formatCompactKeyCount,
  formatVanityCumulativeLabel,
} from '../lib/vanity-progress-client'
import { createAtomicMockBlockCollection } from './test-recovery-blocks-claim'

const ORIGIN = 'http://localhost:3000'
const TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd__'

const makeReq = (path: string, method = 'GET', headers: Record<string, string> = {}, body?: string): NextRequest =>
  new NextRequest(`${ORIGIN}${path}`, { method, headers, ...(body ? { body } : {}) })

const createMockProgressCollection = (): VanityProgressLogCollectionLike => {
  const docs = new Map<string, VanityProgressLogDocument>()
  const keyOf = (userId: string, runId: string): string => `${userId}::${runId}`
  const matchUserFilter = (doc: VanityProgressLogDocument, filter: Record<string, unknown>): boolean => {
    const u = filter.userId
    if (typeof u === 'string') return doc.userId === u
    if (u && typeof u === 'object') {
      const inList = Reflect.get(u, '$in')
      if (Array.isArray(inList)) return inList.includes(doc.userId)
    }
    return false
  }
  return {
    createIndex: async () => 'ok',
    updateOne: async (filter, update, opts) => {
      const userId = String(filter.userId ?? '')
      const runId = String(filter.runId ?? '')
      const k = keyOf(userId, runId)
      const existing = docs.get(k)
      const incObj = Reflect.get(update, '$inc')
      const setObj = Reflect.get(update, '$set')
      const setOnIns = Reflect.get(update, '$setOnInsert')
      const incKeys = incObj && typeof incObj === 'object' ? Number(Reflect.get(incObj, 'keysGenerated') ?? 0) : 0
      if (!existing) {
        if (!opts?.upsert) return { matchedCount: 0, modifiedCount: 0 }
        const createdAt = setOnIns && typeof setOnIns === 'object' ? String(Reflect.get(setOnIns, 'createdAt') ?? '') : ''
        const next: VanityProgressLogDocument = {
          userId,
          runId,
          sessionId: setObj && typeof setObj === 'object' ? String(Reflect.get(setObj, 'sessionId') ?? '') : '',
          keysGenerated: incKeys,
          ...(setObj && typeof setObj === 'object' && Reflect.get(setObj, 'mode') ? { mode: Reflect.get(setObj, 'mode') as VanityProgressLogDocument['mode'] } : {}),
          createdAt,
          updatedAt: setObj && typeof setObj === 'object' ? String(Reflect.get(setObj, 'updatedAt') ?? createdAt) : createdAt,
        }
        docs.set(k, next)
        return { matchedCount: 0, modifiedCount: 1 }
      }
      const next: VanityProgressLogDocument = {
        ...existing,
        keysGenerated: existing.keysGenerated + incKeys,
        sessionId: setObj && typeof setObj === 'object' ? String(Reflect.get(setObj, 'sessionId') ?? existing.sessionId) : existing.sessionId,
        updatedAt: setObj && typeof setObj === 'object' ? String(Reflect.get(setObj, 'updatedAt') ?? existing.updatedAt) : existing.updatedAt,
      }
      docs.set(k, next)
      return { matchedCount: 1, modifiedCount: 1 }
    },
    findDocs: async (filter) => Array.from(docs.values()).filter((d) => matchUserFilter(d, filter)).map((d) => ({ ...d })),
  }
}

const walkFiles = (dir: string): string[] => {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walkFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

const makeSyntheticPkrWorker = (visited: Set<string>, overlaps: string[], delayMs = 2): Worker => {
  const fake = {
    onmessage: null as ((ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => void) | null,
    onerror: null as ((ev: ErrorEvent) => void) | null,
    postMessage(cmd: Record<string, unknown>) {
      if (cmd.type !== 'start') return
      const start = BigInt(String(cmd.startIndex))
      const end = BigInt(String(cmd.endIndex))
      for (let i = start; i < end; i += BigInt(1)) {
        const key = i.toString()
        if (visited.has(key)) overlaps.push(key)
        visited.add(key)
      }
      setTimeout(() => {
        fake.onmessage?.({
          data: {
            type: 'finished',
            shardIndex: Number(cmd.shardIndex),
            testedCount: Number(end - start),
            finalOffset: end.toString(),
            found: false,
          },
        } as MessageEvent<PartialKeyRecoveryWorkerMessage>)
      }, delayMs)
    },
    terminate() {},
  }
  return fake as unknown as Worker
}

const testPkrDedup = async (): Promise<void> => {
  console.log('=== 1. Partial Key Recovery recovery_blocks Dedup Proof ===')
  const col = createAtomicMockBlockCollection()
  const svc = createRecoveryBlocksService(col)
  const runId = 'pkr-dedup-run-v0150'
  const blockSize = BigInt(32)
  const totalCombinations = BigInt(256)

  const sharedFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { action: string; claimedBy?: string; blockIndex?: number; totalCombinations?: string }
    if (body.action === 'claim-next-free-block') {
      const res = await svc.claimNextFreeBlock({
        userId: 'site-owner', runId, claimedBy: body.claimedBy ?? 'anon',
        totalCombinations: BigInt(body.totalCombinations ?? '0'), blockSize,
      })
      return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (body.action === 'mark-done') {
      const ok = await svc.markBlockDone('site-owner', runId, body.blockIndex ?? -1, body.claimedBy)
      return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 404, headers: { 'content-type': 'application/json' } })
    }
    if (body.action === 'release') {
      const ok = await svc.releaseBlock('site-owner', runId, body.blockIndex ?? -1, body.claimedBy)
      return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 404, headers: { 'content-type': 'application/json' } })
    }
    return new Response('{}', { status: 400 })
  }

  const visited = new Set<string>()
  const overlaps: string[] = []
  const runClient = (clientId: string): Promise<number> => new Promise((resolve, reject) => {
    const client = createRecoveryBlockClient({ runId, clientId, totalCombinations, fetchImpl: sharedFetch })
    assert.ok(client)
    startPartialKeyRecoveryPool({
      template: TEMPLATE, granularity: 'nibble', workerCount: 2, blockClient: client,
      spawnWorker: () => makeSyntheticPkrWorker(visited, overlaps, clientId === 'pkr-tab-A' ? 2 : 3),
      onFinished: (_found, total) => resolve(total),
      onError: (msg) => reject(new Error(msg)),
    })
  })

  const [tabATested, tabBTested] = await Promise.all([runClient('pkr-tab-A'), runClient('pkr-tab-B')])
  assert.strictEqual(overlaps.length, 0)
  assert.strictEqual(visited.size, 256)
  assert.strictEqual(tabATested + tabBTested, 256)
  const counts = await svc.getBlockCounts('site-owner', runId)
  assert.deepStrictEqual(counts, { free: 0, claimed: 0, done: 8, totalAllocated: 8 })
  assert.strictEqual(RECOVERY_BLOCK_SIZE, BigInt(1) << BigInt(22))
  console.log(`PASS PKR dedup: tabA=${tabATested} keys, tabB=${tabBTested} keys, uniqueVisited=${visited.size}/256, overlaps=${overlaps.length}, counts=${JSON.stringify(counts)}`)
}

const testVanityIsolationAndAuth = async (): Promise<void> => {
  console.log('\n=== 2. Vanity Isolation, Service & API Auth Checks ===')
  const candidateDirs = ['app', 'components', 'lib'].map((d) => walkFiles(d)).flat()
  const vanityFiles = candidateDirs.filter((f) => /vanity/i.test(f) && !f.includes('vanity-progress-log-db'))
  const badRefs: string[] = []
  for (const f of vanityFiles) {
    const src = readFileSync(f, 'utf8')
    if (/recovery_blocks|recovery-blocks|claimNextFreeBlock|claim-next-free-block|block-sync/.test(src)) {
      badRefs.push(f)
    }
  }
  assert.strictEqual(badRefs.length, 0, `Vanity files must never touch recovery_blocks: ${badRefs.join(', ')}`)
  console.log(`PASS Vanity isolation scan: checked ${vanityFiles.length} vanity files -> 0 recovery_blocks references`)

  const col = createMockProgressCollection()
  const progressSvc = createVanityProgressLogService(col)
  assert.deepStrictEqual(Object.keys(progressSvc).sort(), ['getProgressSummary', 'recordProgressDelta'])
  await progressSvc.recordProgressDelta({ userId: 'site-owner', runId: 'r-old', sessionId: 's-old', deltaKeys: 327_600_000_000, mode: 'raw-key' })
  await progressSvc.recordProgressDelta({ userId: 'site-owner', runId: 'r-1', sessionId: 's-cur', deltaKeys: 6_200_000_000, mode: 'raw-key' })
  await progressSvc.recordProgressDelta({ userId: 'site-owner', runId: 'r-1', sessionId: 's-cur', deltaKeys: 6_200_000_000, mode: 'raw-key' })
  const summary = await progressSvc.getProgressSummary({ readUserIds: ['site-owner'], sessionId: 's-cur', runId: 'r-1' })
  assert.strictEqual(summary.sessionKeys, 12_400_000_000)
  assert.strictEqual(summary.allTimeKeys, 340_000_000_000)
  assert.strictEqual(formatCompactKeyCount(summary.sessionKeys), '12.4B')
  assert.strictEqual(formatCompactKeyCount(summary.allTimeKeys), '340B')
  assert.strictEqual(
    formatVanityCumulativeLabel(summary.sessionKeys, summary.allTimeKeys),
    '12.4B tried this session, 340B all-time',
  )
  console.log(`PASS cumulative formatter & log service: "${formatVanityCumulativeLabel(summary.sessionKeys, summary.allTimeKeys)}" (runCount=${summary.runCount})`)

  const prevPasscode = process.env.SITE_PASSCODE
  try {
    delete process.env.SITE_PASSCODE
    const r503Get = await progressGet(makeReq('/api/vanity/progress'))
    const r503Post = await progressPost(makeReq('/api/vanity/progress', 'POST', { origin: ORIGIN, 'content-type': 'application/json' }, '{}'))
    assert.strictEqual(r503Get.status, 503)
    assert.strictEqual(r503Post.status, 503)

    process.env.SITE_PASSCODE = `ephemeral-vpl-${randomBytes(8).toString('hex')}`
    const fakeBearer = { authorization: `Bearer ${'0'.repeat(64)}`, origin: ORIGIN, 'content-type': 'application/json' }
    const r401Get = await progressGet(makeReq('/api/vanity/progress', 'GET', fakeBearer))
    const r401Post = await progressPost(makeReq('/api/vanity/progress', 'POST', fakeBearer, '{}'))
    assert.strictEqual(r401Get.status, 401)
    assert.strictEqual(r401Post.status, 401)

    const loginRes = await authPost(makeReq('/api/auth', 'POST', { 'content-type': 'application/json' }, JSON.stringify({ passcode: process.env.SITE_PASSCODE })))
    assert.strictEqual(loginRes.status, 200)
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? ''
    const r403 = await progressPost(makeReq('/api/vanity/progress', 'POST', { cookie: `${SESSION_COOKIE_NAME}=${token}`, origin: 'https://evil.example', 'content-type': 'application/json' }, '{}'))
    assert.strictEqual(r403.status, 403)
    console.log(`PASS /api/vanity/progress route guards: 503=(${r503Get.status},${r503Post.status}), 401=(${r401Get.status},${r401Post.status}), csrf403=${r403.status}`)
  } finally {
    if (prevPasscode === undefined) delete process.env.SITE_PASSCODE
    else process.env.SITE_PASSCODE = prevPasscode
  }
}

const runKeysPerSecBenchmark = async (): Promise<void> => {
  console.log('\n=== 3. Vanity keys/s Overhead Benchmark (Baseline vs vanity_progress_log) ===')
  const cfg = compileVanityConfig({ patterns: [{ id: 'bench-p', mode: 'prefix', prefix: 'ffffffffffff', suffix: '' }] })
  const patterns = cfg.compiledPatterns
  const stepper = createVanityStepper()
  // Warm up JIT & affine table
  stepper.stepBatch(patterns, 20_480)

  const col = createMockProgressCollection()
  const svc = createVanityProgressLogService(col)
  let logPostCount = 0
  const mockProgressFetch: typeof fetch = async (_url, init) => {
    logPostCount += 1
    const body = JSON.parse(String(init?.body ?? '{}')) as { runId: string; sessionId: string; deltaKeys: number; mode?: 'raw-key' | 'seed-12' | 'base58' }
    await svc.recordProgressDelta({ userId: 'site-owner', runId: body.runId, sessionId: body.sessionId, deltaKeys: body.deltaKeys, mode: body.mode })
    const summary = await svc.getProgressSummary({ readUserIds: ['site-owner'], sessionId: body.sessionId, runId: body.runId })
    return new Response(JSON.stringify({ ok: true, ...summary }), { status: 200, headers: { 'content-type': 'application/json' } })
  }

  const TRIALS = 3
  const BATCHES_PER_TRIAL = 32
  const BATCH_SIZE = 2048
  const KEYS_PER_TRIAL = BATCHES_PER_TRIAL * BATCH_SIZE

  const measurePass = async (withReporter: boolean, trialIdx: number): Promise<number> => {
    const reporter = withReporter
      ? createVanityProgressReporter({ sessionId: 'bench-sess', flushIntervalMs: 5000, fetchImpl: mockProgressFetch })
      : null
    const runId = `bench-run-${trialIdx}`
    let total = 0
    let lastTick = performance.now()
    const t0 = performance.now()
    for (let b = 0; b < BATCHES_PER_TRIAL; b += 1) {
      const out = stepper.stepBatch(patterns, BATCH_SIZE)
      total += out.attemptsDone
      const now = performance.now()
      if (now - lastTick >= 250) {
        lastTick = now
        reporter?.recordRunProgress(runId, total, 'raw-key')
      }
    }
    if (reporter) await reporter.flushRunProgress(runId, total, 'raw-key')
    const elapsedSec = (performance.now() - t0) / 1000
    return total / elapsedSec
  }

  const baseRates: number[] = []
  const loggedRates: number[] = []
  for (let t = 0; t < TRIALS; t += 1) {
    baseRates.push(await measurePass(false, t))
    loggedRates.push(await measurePass(true, t))
  }

  const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
  const baseMean = avg(baseRates)
  const loggedMean = avg(loggedRates)
  const overheadPct = ((baseMean - loggedMean) / baseMean) * 100
  const loggedSummary = await svc.getProgressSummary({ readUserIds: ['site-owner'], sessionId: 'bench-sess' })
  assert.strictEqual(loggedSummary.allTimeKeys, TRIALS * KEYS_PER_TRIAL)
  assert.ok(logPostCount >= TRIALS, 'Final stop flush must persist all cumulative keys')
  assert.ok(overheadPct < 5, `Expected negligible <5% overhead, got ${overheadPct.toFixed(2)}%`)

  console.log(`Baseline trials (keys/s): [${baseRates.map((r) => Math.round(r)).join(', ')}] mean=${Math.round(baseMean)}/s`)
  console.log(`Logged trials   (keys/s): [${loggedRates.map((r) => Math.round(r)).join(', ')}] mean=${Math.round(loggedMean)}/s`)
  console.log(`Measured overhead: ${overheadPct.toFixed(2)}% (${logPostCount} async progress flushes, logged=${loggedSummary.allTimeKeys.toLocaleString()} keys)`)
  console.log('\nALL PKR DEDUP & VANITY PROGRESS LOG TESTS PASSED')
}

const main = async (): Promise<void> => {
  await testPkrDedup()
  await testVanityIsolationAndAuth()
  await runKeysPerSecBenchmark()
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
