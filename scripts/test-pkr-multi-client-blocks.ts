// scripts/test-pkr-multi-client-blocks.ts — Two-client dynamic block claiming with zero overlap + offline local shard fallback
import assert from 'node:assert/strict'
import { createRecoveryBlocksService } from '../lib/db/recovery-blocks-db'
import {
  createRecoveryBlockClient, runPartialKeyRecoverySearch, startPartialKeyRecoveryPool,
  type PartialKeyRecoveryWorkerMessage,
} from '../lib/partial-key-recovery'
import { createAtomicMockBlockCollection } from './test-recovery-blocks-claim'

const TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'.slice(0, 62) + '__'

const makeSyntheticWorker = (visited: Set<string>, overlaps: string[], delayMs = 2): Worker => {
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

const main = async (): Promise<void> => {
  // 1. Two-client dynamic claiming with 2 workers each over 256 keys (8 blocks of 32 keys)
  const mockCol = createAtomicMockBlockCollection()
  const svc = createRecoveryBlocksService(mockCol)
  const runId = 'pkr-multi-client-run-1'
  const blockSize = BigInt(32)
  const totalCombinations = BigInt(256)

  const sharedFetch: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { action: string; claimedBy?: string; blockIndex?: number; totalCombinations?: string }
    if (body.action === 'claim-next-free-block') {
      const res = await svc.claimNextFreeBlock({
        userId: 'owner', runId, claimedBy: body.claimedBy ?? 'anon',
        totalCombinations: BigInt(body.totalCombinations ?? '0'), blockSize,
      })
      return new Response(JSON.stringify({ ok: true, ...res }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (body.action === 'mark-done') {
      const ok = await svc.markBlockDone('owner', runId, body.blockIndex ?? -1, body.claimedBy)
      return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 404, headers: { 'content-type': 'application/json' } })
    }
    if (body.action === 'release') {
      const ok = await svc.releaseBlock('owner', runId, body.blockIndex ?? -1, body.claimedBy)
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
      spawnWorker: () => makeSyntheticWorker(visited, overlaps, clientId === 'client-1' ? 3 : 4),
      onFinished: (_found, total) => resolve(total),
      onError: (msg) => reject(new Error(msg)),
    })
  })

  const [t1, t2] = await Promise.all([runClient('client-1'), runClient('client-2')])
  assert.strictEqual(overlaps.length, 0, `Expected zero overlapping keys across clients, got ${overlaps.length}`)
  assert.strictEqual(visited.size, 256)
  assert.strictEqual(t1 + t2, 256)
  const counts = await svc.getBlockCounts('owner', runId)
  assert.deepStrictEqual(counts, { free: 0, claimed: 0, done: 8, totalAllocated: 8 })
  console.log(`PASS multi-client no-overlap: client-1=${t1}, client-2=${t2}, uniqueKeys=${visited.size}, overlaps=0, counts=${JSON.stringify(counts)}`)

  // 2. Offline fallback when route returns 503
  const offlineFetch: typeof fetch = async () => new Response('offline', { status: 503 })
  const offlineVisited = new Set<string>()
  const offlineOverlaps: string[] = []
  const offlineTotal = await new Promise<number>((resolve, reject) => {
    const client = createRecoveryBlockClient({ runId: 'offline-run-1', clientId: 'off-1', totalCombinations, fetchImpl: offlineFetch })
    assert.ok(client)
    startPartialKeyRecoveryPool({
      template: TEMPLATE, granularity: 'nibble', workerCount: 2, blockClient: client,
      spawnWorker: () => makeSyntheticWorker(offlineVisited, offlineOverlaps, 2),
      onFinished: (_found, total) => resolve(total),
      onError: (msg) => reject(new Error(msg)),
    })
  })
  assert.strictEqual(offlineTotal, 256)
  assert.strictEqual(offlineVisited.size, 256)
  assert.strictEqual(offlineOverlaps.length, 0)
  // Sanity check fallback synchronous runner still runs directly
  let syncDone = false
  runPartialKeyRecoverySearch(
    { template: TEMPLATE, granularity: 'nibble', shard: { shardIndex: 0, totalShards: 1, startIndex: BigInt(0), endIndex: BigInt(4), totalKeys: BigInt(4) }, startOffset: BigInt(0) },
    (m) => { if (m.type === 'finished') syncDone = true },
  )
  assert.strictEqual(syncDone, true)
  console.log(`PASS offline fallback: total=${offlineTotal}, uniqueKeys=${offlineVisited.size}, syncFallback=${syncDone}`)
  console.log('\nALL MULTI-CLIENT BLOCK POOL TESTS PASSED')
}

main().catch((err: unknown) => { console.error(err); process.exit(1) })
