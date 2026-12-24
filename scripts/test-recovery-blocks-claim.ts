// scripts/test-recovery-blocks-claim.ts — Auth checks (503/401/403/400) + concurrent two-client atomic claim test with zero duplicate blocks
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'
import { POST as authPost } from '../app/api/auth/route'
import { DELETE as blkDelete, GET as blkGet, POST as blkPost } from '../app/api/secrets/recovery-blocks/[runId]/route'
import { SESSION_COOKIE_NAME } from '../lib/auth/session'
import {
  createRecoveryBlocksService, RECOVERY_BLOCK_SIZE,
  type RecoveryBlockCollectionLike, type RecoveryBlockDocument,
} from '../lib/db/recovery-blocks-db'

const ORIGIN = 'http://localhost:3000'
const makeReq = (path: string, method = 'GET', headers: Record<string, string> = {}, body?: string): NextRequest =>
  new NextRequest(`${ORIGIN}${path}`, { method, headers, ...(body ? { body } : {}) })
const ctx = (runId: string) => ({ params: Promise.resolve({ runId }) })

export const createAtomicMockBlockCollection = (): RecoveryBlockCollectionLike => {
  const docs: RecoveryBlockDocument[] = []
  let seq = 0
  const matches = (doc: RecoveryBlockDocument, filter: Record<string, unknown>): boolean =>
    Object.entries(filter).every(([k, v]) => Reflect.get(doc, k) === v)

  return {
    createIndex: async () => 'ok',
    findOneAndUpdate: async (filter, update, opts) => {
      await Promise.resolve()
      const candidates = docs.filter((d) => matches(d, filter))
      if (opts.sort && typeof opts.sort === 'object' && Reflect.get(opts.sort, 'blockIndex') === 1) {
        candidates.sort((a, b) => a.blockIndex - b.blockIndex)
      }
      const target = candidates[0]
      if (!target) return null
      const setObj = Reflect.get(update, '$set')
      if (setObj && typeof setObj === 'object') {
        const idx = docs.indexOf(target)
        const updated: RecoveryBlockDocument = { ...target, ...(setObj as Partial<RecoveryBlockDocument>) }
        docs[idx] = updated
        return { ...updated }
      }
      return { ...target }
    },
    findOne: async (filter, opts) => {
      await Promise.resolve()
      const candidates = docs.filter((d) => matches(d, filter))
      if (opts && opts.sort && typeof opts.sort === 'object' && Reflect.get(opts.sort, 'blockIndex') === -1) {
        candidates.sort((a, b) => b.blockIndex - a.blockIndex)
      }
      return candidates[0] ? { ...candidates[0] } : null
    },
    insertOne: async (doc) => {
      seq += 1
      await Promise.resolve()
      if (docs.some((d) => d.runId === doc.runId && d.blockIndex === doc.blockIndex)) {
        const err = new Error(`E11000 duplicate key ${seq}`)
        Reflect.set(err, 'code', 11000)
        throw err
      }
      docs.push({ ...doc })
      return { insertedId: `mock-${seq}` }
    },
    updateOne: async (filter, update) => {
      await Promise.resolve()
      const idx = docs.findIndex((d) => matches(d, filter))
      if (idx < 0) return { matchedCount: 0, modifiedCount: 0 }
      const setObj = Reflect.get(update, '$set')
      if (setObj && typeof setObj === 'object') {
        docs[idx] = { ...docs[idx], ...(setObj as Partial<RecoveryBlockDocument>) }
      }
      return { matchedCount: 1, modifiedCount: 1 }
    },
    countDocuments: async (filter) => docs.filter((d) => matches(d, filter)).length,
    deleteMany: async (filter) => {
      let deleted = 0
      for (let i = docs.length - 1; i >= 0; i -= 1) {
        if (matches(docs[i], filter)) { docs.splice(i, 1); deleted += 1 }
      }
      return { deletedCount: deleted }
    },
  }
}

const main = async (): Promise<void> => {
  const prevPasscode = process.env.SITE_PASSCODE
  const testPasscode = `ephemeral-blk-${randomBytes(8).toString('hex')}`
  const runId = `test-blk-${randomBytes(6).toString('hex')}`

  try {
    // 1. Route auth & validation checks
    delete process.env.SITE_PASSCODE
    const r503Get = await blkGet(makeReq(`/api/secrets/recovery-blocks/${runId}`), ctx(runId))
    const r503Post = await blkPost(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'POST', { origin: ORIGIN, 'content-type': 'application/json' }, '{}'), ctx(runId))
    const r503Del = await blkDelete(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'DELETE', { origin: ORIGIN }), ctx(runId))
    console.log(`503 unset SITE_PASSCODE: GET=${r503Get.status}, POST=${r503Post.status}, DELETE=${r503Del.status}`)
    assert.strictEqual(r503Get.status, 503)
    assert.strictEqual(r503Post.status, 503)
    assert.strictEqual(r503Del.status, 503)

    process.env.SITE_PASSCODE = testPasscode
    const fakeBearer = { authorization: `Bearer ${'0'.repeat(64)}`, origin: ORIGIN, 'content-type': 'application/json' }
    const r401Get = await blkGet(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'GET', fakeBearer), ctx(runId))
    const r401Post = await blkPost(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'POST', fakeBearer, JSON.stringify({ action: 'claim-next-free-block', claimedBy: 'c1', totalCombinations: '100' })), ctx(runId))
    console.log(`401 fake Bearer: GET=${r401Get.status}, POST=${r401Post.status}`)
    assert.strictEqual(r401Get.status, 401)
    assert.strictEqual(r401Post.status, 401)

    const loginRes = await authPost(makeReq('/api/auth', 'POST', { 'content-type': 'application/json' }, JSON.stringify({ passcode: testPasscode })))
    assert.strictEqual(loginRes.status, 200)
    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? ''
    const okHeaders = { cookie: `${SESSION_COOKIE_NAME}=${token}`, origin: ORIGIN, 'content-type': 'application/json' }

    const r403 = await blkPost(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'POST', { cookie: okHeaders.cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, '{}'), ctx(runId))
    const rBadId = await blkGet(makeReq('/api/secrets/recovery-blocks/bad%20id', 'GET', okHeaders), ctx('bad id'))
    const rBadAct = await blkPost(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'POST', okHeaders, JSON.stringify({ action: 'bogus', claimedBy: 'c1' })), ctx(runId))
    const rBadTot = await blkPost(makeReq(`/api/secrets/recovery-blocks/${runId}`, 'POST', okHeaders, JSON.stringify({ action: 'claim-next-free-block', claimedBy: 'c1', totalCombinations: '-5' })), ctx(runId))
    console.log(`validation: csrf=${r403.status}, badId=${rBadId.status}, badAction=${rBadAct.status}, badTotal=${rBadTot.status}`)
    assert.strictEqual(r403.status, 403)
    const expectedValidationStatus = process.env.MONGODB_URI ? 400 : 503
    assert.strictEqual(rBadId.status, expectedValidationStatus)
    assert.strictEqual(rBadAct.status, expectedValidationStatus)
    assert.strictEqual(rBadTot.status, expectedValidationStatus)

    // 2. Concurrent two-client atomic claim test (10 blocks of 2^22 keys)
    const mockCol = createAtomicMockBlockCollection()
    const svc = createRecoveryBlocksService(mockCol)
    const totalBlocks = 10
    const totalCombinations = RECOVERY_BLOCK_SIZE * BigInt(totalBlocks)

    const clientClaimAll = async (clientId: string): Promise<number[]> => {
      const got: number[] = []
      while (true) {
        const res = await svc.claimNextFreeBlock({ userId: 'owner', runId, claimedBy: clientId, totalCombinations })
        if (!res.block) break
        got.push(res.block.blockIndex)
      }
      return got
    }

    const [c1Blocks, c2Blocks] = await Promise.all([clientClaimAll('client-A'), clientClaimAll('client-B')])
    const combined = [...c1Blocks, ...c2Blocks].sort((a, b) => a - b)
    const uniqueSet = new Set(combined)
    assert.strictEqual(uniqueSet.size, totalBlocks, 'Must allocate every block exactly once with zero duplicates')
    assert.deepStrictEqual(combined, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    console.log(`PASS concurrent claim: client-A=[${c1Blocks.join(',')}], client-B=[${c2Blocks.join(',')}], duplicates=0`)

    // Verify release -> reclaim & mark-done
    const targetBlk = c1Blocks[0]
    assert.strictEqual(await svc.releaseBlock('owner', runId, targetBlk, 'client-A'), true)
    const reclaimed = await svc.claimNextFreeBlock({ userId: 'owner', runId, claimedBy: 'client-B', totalCombinations })
    assert.strictEqual(reclaimed.block?.blockIndex, targetBlk)
    assert.strictEqual(reclaimed.block?.claimedBy, 'client-B')
    assert.strictEqual(await svc.markBlockDone('owner', runId, targetBlk, 'client-B'), true)
    const counts = await svc.getBlockCounts('owner', runId)
    assert.deepStrictEqual(counts, { free: 0, claimed: 9, done: 1, totalAllocated: 10 })
    console.log(`PASS release/reclaim/mark-done: counts=${JSON.stringify(counts)}`)
    console.log('NOTE: live MongoDB 200 round-trip skipped (MONGODB_URI unset in this sandbox)')
    console.log('\nALL RECOVERY BLOCKS TESTS PASSED')
  } finally {
    if (prevPasscode === undefined) delete process.env.SITE_PASSCODE
    else process.env.SITE_PASSCODE = prevPasscode
  }
}

if (process.argv[1]?.endsWith('test-recovery-blocks-claim.ts')) {
  main().catch((err: unknown) => { console.error(err); process.exit(1) })
}
