// scripts/test-pkr-multi-job.ts — Test multi-job coordinator budget (hardwareConcurrency-1), queuing, target isolation, checkpoints, stop, and shard resume
import assert from 'node:assert/strict'
import { privateKeyToAddress } from 'viem/accounts'
import {
  createMultiJobCoordinator,
  getDefaultWorkerBudget,
  runPartialKeyRecoverySearch,
  type MultiJobCheckpoint,
  type MultiJobMatch,
  type MultiJobState,
  type PartialKeyRecoveryWorkerMessage,
} from '../lib/partial-key-recovery'
import type { PartialKeyWorkerCommand } from '../lib/partial-key-recovery/engines/linear/worker'

const deriveAddr = (privHex: string): string =>
  privateKeyToAddress(`0x${privHex}`)

const createSyntheticWorker = (stats: { count: number; maxConcurrent: number; active: number }): Worker => {
  stats.count += 1
  stats.active += 1
  stats.maxConcurrent = Math.max(stats.maxConcurrent, stats.active)
  let closed = false

  const workerObj = {
    onmessage: null as ((ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => void) | null,
    onerror: null as ((ev: ErrorEvent) => void) | null,
    postMessage: (cmd: PartialKeyWorkerCommand) => {
      if (cmd.type === 'start') {
        const startIndex = BigInt(cmd.startIndex)
        const endIndex = BigInt(cmd.endIndex)
        const startOffset = BigInt(cmd.startOffset)
        setTimeout(() => {
          if (closed) return
          runPartialKeyRecoverySearch(
            {
              template: cmd.template,
              granularity: cmd.granularity,
              shard: {
                shardIndex: cmd.shardIndex,
                totalShards: cmd.totalShards,
                startIndex,
                endIndex,
                totalKeys: endIndex - startIndex,
              },
              startOffset,
              targetAddress: cmd.targetAddress,
              matchAddresses: cmd.matchAddresses,
            },
            (msg) => {
              if (!closed && workerObj.onmessage) {
                workerObj.onmessage({ data: msg } as unknown as MessageEvent<PartialKeyRecoveryWorkerMessage>)
              }
            },
          )
        }, 5)
      }
    },
    terminate: () => {
      if (!closed) {
        closed = true
        stats.active = Math.max(0, stats.active - 1)
      }
    },
  }
  return workerObj as unknown as Worker
}

const main = async (): Promise<void> => {
  // 1. Worker budget: hardwareConcurrency - 1 (min 1)
  assert.equal(getDefaultWorkerBudget(1), 1)
  assert.equal(getDefaultWorkerBudget(4), 3)
  assert.equal(getDefaultWorkerBudget(8), 7)
  console.log('PASS budget: hardwareConcurrency - 1 (min 1)')

  // 2. Three synthetic 1-blank (16-key) jobs with budget=2 (hardwareConcurrency=3): 2 run immediately, 3rd queues
  const keyA = '100000000000000000000000000000000000000000000000000000000000000a'
  const keyB = '2000000000000000000000000000000000000000000000000000000000000005'
  const keyC = '300000000000000000000000000000000000000000000000000000000000000c'
  const addrA = deriveAddr(keyA)
  const addrB = deriveAddr(keyB)
  const addrC = deriveAddr(keyC)

  const stats = { count: 0, maxConcurrent: 0, active: 0 }
  const matches: MultiJobMatch[] = []
  const checkpoints: MultiJobCheckpoint[] = []
  let allDoneStates: readonly MultiJobState[] = []

  await new Promise<void>((resolve) => {
    const coord = createMultiJobCoordinator({
      hardwareConcurrency: 3,
      jobs: [
        { id: 'job-a', template: `${keyA.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrA },
        { id: 'job-b', template: `${keyB.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrB },
        { id: 'job-c', template: `${keyC.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrC },
      ],
      spawnWorker: () => createSyntheticWorker(stats),
      onCheckpoint: (cp) => checkpoints.push(cp),
      onMatch: (m) => matches.push(m),
      onAllDone: (s) => { allDoneStates = s; resolve() },
    })
    assert.equal(coord.budget, 2)
    coord.start()
    const init = coord.getStates()
    assert.equal(init.filter((j) => j.status === 'running').length, 2, 'Exactly budget=2 jobs start immediately')
    assert.equal(init.filter((j) => j.status === 'queued').length, 1, 'Extra 3rd job queues')
  })

  assert.ok(stats.maxConcurrent <= 2, `Worker concurrency ${stats.maxConcurrent} exceeded budget 2`)
  assert.equal(matches.length, 3, 'Each job must find its own target only')
  assert.equal(matches.find((m) => m.jobId === 'job-a')?.derivedAddress.toLowerCase(), addrA.toLowerCase())
  assert.equal(matches.find((m) => m.jobId === 'job-b')?.derivedAddress.toLowerCase(), addrB.toLowerCase())
  assert.equal(matches.find((m) => m.jobId === 'job-c')?.derivedAddress.toLowerCase(), addrC.toLowerCase())
  assert.ok(allDoneStates.every((s) => s.status === 'matched'))
  assert.ok(checkpoints.some((c) => c.jobId === 'job-a') && checkpoints.some((c) => c.jobId === 'job-c'))
  console.log(`PASS multi-job: maxConcurrent=${stats.maxConcurrent}<=2, 3/3 isolated matches, queuing & checkpoints verified`)

  // 3. Resume preserves stored shard ranges (non-uniform [0..5, 5..16]), per-job stop & target isolation work
  const resumeStats = { count: 0, maxConcurrent: 0, active: 0 }
  const resumeCheckpoints: MultiJobCheckpoint[] = []
  const resumeMatches: MultiJobMatch[] = []
  const savedShards = [
    { shardIndex: 0, startIndex: '0', endIndex: '5', currentOffset: '5', nextStartIndex: '5', remaining: '0', isComplete: true },
    { shardIndex: 1, startIndex: '5', endIndex: '16', currentOffset: '9', nextStartIndex: '9', remaining: '7', isComplete: false },
  ]
  let resumeAllStates: readonly MultiJobState[] = []
  await new Promise<void>((resolve) => {
    const coord = createMultiJobCoordinator({
      hardwareConcurrency: 5,
      jobs: [
        { id: 'job-resume', template: `${keyA.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrA, savedShards },
        { id: 'job-stop', template: `${keyB.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrB },
        { id: 'job-mismatch', template: `${keyA.slice(0, 63)}_`, granularity: 'nibble', targetAddress: addrB },
      ],
      spawnWorker: () => createSyntheticWorker(resumeStats),
      onCheckpoint: (cp) => resumeCheckpoints.push(cp),
      onMatch: (m) => resumeMatches.push(m),
      onAllDone: (s) => { resumeAllStates = s; resolve() },
    })
    coord.start()
    coord.stopJob('job-stop')
    const stopSt = coord.getStates().find((s) => s.id === 'job-stop')
    assert.equal(stopSt?.status, 'stopped')
  })
  const resumedCp = resumeCheckpoints.find((c) => c.jobId === 'job-resume')
  assert.ok(resumedCp)
  assert.equal(resumedCp.workerCount, 2, 'Resume must keep stored shard count')
  assert.equal(resumedCp.shards[0].startIndex, '0')
  assert.equal(resumedCp.shards[0].endIndex, '5')
  assert.equal(resumedCp.shards[1].startIndex, '5')
  assert.equal(resumedCp.shards[1].endIndex, '16')
  assert.equal(resumeMatches.length, 1)
  assert.equal(resumeMatches[0].jobId, 'job-resume')
  const mismatchSt = resumeAllStates.find((s) => s.id === 'job-mismatch')
  assert.equal(mismatchSt?.status, 'finished')
  assert.equal(mismatchSt?.match, null, 'Mismatched target job must finish with zero matches')
  console.log('PASS resume+stop+isolation: non-uniform stored shard ranges preserved, stop & target isolation verified')

  // 4. Empty-target jobs: match against matchAddresses when provided, or scan cleanly when omitted
  const emptyStats = { count: 0, maxConcurrent: 0, active: 0 }
  const emptyMatches: MultiJobMatch[] = []
  let emptyAllStates: readonly MultiJobState[] = []
  await new Promise<void>((resolve) => {
    const coord = createMultiJobCoordinator({
      hardwareConcurrency: 3,
      jobs: [
        { id: 'job-empty-own', template: `${keyA.slice(0, 63)}_`, granularity: 'nibble', matchAddresses: [addrA] },
        { id: 'job-empty-scan', template: `${keyB.slice(0, 63)}_`, granularity: 'nibble' },
      ],
      spawnWorker: () => createSyntheticWorker(emptyStats),
      onMatch: (m) => emptyMatches.push(m),
      onAllDone: (s) => { emptyAllStates = s; resolve() },
    })
    coord.start()
  })
  const emptyOwnSt = emptyAllStates.find((s) => s.id === 'job-empty-own')
  const emptyScanSt = emptyAllStates.find((s) => s.id === 'job-empty-scan')
  assert.equal(emptyOwnSt?.status, 'matched', 'Empty-target job with matchAddresses must match own wallet')
  assert.equal(emptyMatches.find((m) => m.jobId === 'job-empty-own')?.derivedAddress.toLowerCase(), addrA.toLowerCase())
  assert.equal(emptyScanSt?.status, 'finished', 'Empty-target job without matchAddresses must finish cleanly')
  assert.equal(emptyScanSt?.match, null, 'Empty-target scan-only job must have no match')
  console.log('PASS empty-target: matchAddresses matched & scan-only job finished cleanly')

  // 5. Explicit per-job workerCount spawns N workers and splits shards cleanly (no silent shrink to 1)
  const spawnedShards: Array<{ shardIndex: number; totalShards: number; start: string; end: string }> = []
  const explicitWorkers: Worker[] = []
  const makeSpyWorker = (): Worker => {
    let closed = false
    const wObj = {
      onmessage: null as ((ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => void) | null,
      onerror: null as ((ev: ErrorEvent) => void) | null,
      postMessage: (cmd: PartialKeyWorkerCommand) => {
        if (cmd.type === 'start') {
          spawnedShards.push({ shardIndex: cmd.shardIndex, totalShards: cmd.totalShards, start: cmd.startIndex, end: cmd.endIndex })
          setTimeout(() => {
            if (!closed && wObj.onmessage) {
              wObj.onmessage({
                data: { type: 'finished', shardIndex: cmd.shardIndex, testedCount: 1, finalOffset: cmd.endIndex, found: false },
              } as unknown as MessageEvent<PartialKeyRecoveryWorkerMessage>)
            }
          }, 10)
        }
      },
      terminate: () => { closed = true },
    }
    const castW = wObj as unknown as Worker
    explicitWorkers.push(castW)
    return castW
  }
  await new Promise<void>((resolve) => {
    const coord = createMultiJobCoordinator({
      hardwareConcurrency: 5,
      jobs: [
        { id: 'job-3w-a', template: `${keyA.slice(0, 62)}__`, granularity: 'nibble', workerCount: 3 },
        { id: 'job-3w-b', template: `${keyB.slice(0, 62)}__`, granularity: 'nibble', workerCount: 3 },
      ],
      spawnWorker: makeSpyWorker,
      onAllDone: () => resolve(),
    })
    assert.equal(coord.budget, 4)
    coord.start()
    const st = coord.getStates()
    assert.equal(st[0].status, 'running')
    assert.equal(st[0].workerCount, 3, 'Job A must run with requested 3 workers')
    assert.equal(st[1].status, 'queued', 'Job B requesting 3w must queue under 4w budget instead of shrinking to 1w')
  })
  assert.equal(explicitWorkers.length, 6, '3 workers spawned for Job A + 3 workers spawned for Job B')
  const firstJobShards = spawnedShards.slice(0, 3)
  assert.deepEqual(firstJobShards.map((s) => s.totalShards), [3, 3, 3])
  assert.equal(firstJobShards[0].start, '0')
  assert.equal(firstJobShards[0].end, firstJobShards[1].start)
  assert.equal(firstJobShards[1].end, firstJobShards[2].start)
  assert.equal(firstJobShards[2].end, '256')
  console.log('PASS explicit workerCount N-worker shard split: 3w+3w queued under 4w budget, shards [0..85, 85..170, 170..256]')

  console.log('\nALL PKR MULTI-JOB COORDINATOR TESTS PASSED')
}

main().catch((err: unknown) => { console.error(err); process.exit(1) })
