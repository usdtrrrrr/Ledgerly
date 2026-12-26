// scripts/test-pkr-combined-coordinator.ts — Test unified coordinator sharing Pair #1 (single-run) & Multi-Pair Queue, worker budget enforcement, and shared history
import assert from 'node:assert/strict'
import type { PartialKeyRecoveryWorkerMessage } from '../lib/partial-key-recovery'
import type { PartialKeyWorkerCommand } from '../lib/partial-key-recovery/engines/linear/worker'
import { usePartialKeyCoordinatorStore } from '../store/partial-key-coordinator'

const TPL_1 = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const TPL_2 = '1123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const TPL_3 = '2123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'

const run = async (): Promise<void> => {
  const store = usePartialKeyCoordinatorStore.getState()
  assert.equal(store.pairs.length, 1, 'Store starts with Pair #1 initialized')
  assert.equal(store.pairs[0].id, 'pkr-pair-initial-1', 'Pair #1 has fixed initial id')
  assert.equal(store.pairs[0].label, 'Pair #1')

  // 1. Single-run panel syncs directly into Pair #1
  store.syncPair1({
    template: TPL_1,
    target: '0x1111111111111111111111111111111111111111',
    granularity: 'nibble',
    workerCount: 2,
  })
  const pair1 = usePartialKeyCoordinatorStore.getState().pairs[0]
  assert.equal(pair1.template, TPL_1, 'Pair #1 template synced')
  assert.equal(pair1.target, '0x1111111111111111111111111111111111111111', 'Pair #1 target synced')
  assert.equal(pair1.workerCount, 2, 'Pair #1 workerCount synced')
  console.log('PASS single-run panel synchronizes with Pair #1 in unified coordinator store')

  // 2. Add Pair #2 and Pair #3 to the queue
  store.addPair()
  store.addPair()
  const pairs = usePartialKeyCoordinatorStore.getState().pairs
  assert.equal(pairs.length, 3, 'Queue now has 3 pairs')
  assert.equal(pairs[0].label, 'Pair #1')
  assert.equal(pairs[1].label, 'Pair #2')
  assert.equal(pairs[2].label, 'Pair #3')

  store.updatePair(pairs[1].id, { template: TPL_2, workerCount: 2 })
  store.updatePair(pairs[2].id, { template: TPL_3, workerCount: 2 })

  // 3. Set strict budget of 4w (hardwareConcurrency = 5 => 4w)
  store.setBudget(4)
  assert.equal(usePartialKeyCoordinatorStore.getState().budget, 4)

  const stats = { activeWorkers: 0, maxConcurrentWorkers: 0 }
  const createMockWorker = (): Worker => {
    let closed = false
    stats.activeWorkers += 1
    stats.maxConcurrentWorkers = Math.max(stats.maxConcurrentWorkers, stats.activeWorkers)
    const w = {
      onmessage: null as ((ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => void) | null,
      onerror: null as ((ev: ErrorEvent) => void) | null,
      postMessage: (cmd: PartialKeyWorkerCommand) => {
        if (cmd.type === 'start') {
          setTimeout(() => {
            if (closed) return
            w.onmessage?.(new MessageEvent<PartialKeyRecoveryWorkerMessage>('message', {
              data: {
                type: 'progress',
                shardIndex: cmd.shardIndex,
                testedCount: 100,
                currentOffset: (BigInt(cmd.startOffset) + BigInt(100)).toString(),
                ratePerSec: 1000,
                elapsedMs: 10,
              },
            }))
          }, 10)
        }
      },
      terminate: () => {
        if (!closed) {
          closed = true
          stats.activeWorkers = Math.max(0, stats.activeWorkers - 1)
        }
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    } as unknown as Worker
    return w
  }

  // 4. Start all: Pair #1 (2w) + Pair #2 (2w) fill 4w budget; Pair #3 (2w) must be queued
  store.startAll(5, createMockWorker)
  await new Promise((r) => setTimeout(r, 40))

  const statesAfterStart = usePartialKeyCoordinatorStore.getState().jobStates
  assert.equal(statesAfterStart[pairs[0].id]?.status, 'running', 'Pair #1 is running')
  assert.equal(statesAfterStart[pairs[0].id]?.workerCount, 2, 'Pair #1 has 2 workers')
  assert.equal(statesAfterStart[pairs[1].id]?.status, 'running', 'Pair #2 is running')
  assert.equal(statesAfterStart[pairs[1].id]?.workerCount, 2, 'Pair #2 has 2 workers')
  assert.equal(statesAfterStart[pairs[2].id]?.status, 'queued', 'Pair #3 is queued')
  assert.equal(statesAfterStart[pairs[2].id]?.workerCount, 0, 'Queued Pair #3 has 0 workers')
  assert.equal(usePartialKeyCoordinatorStore.getState().activeWorkers, 4, 'Active workers equal budget (4w)')
  assert.ok(stats.maxConcurrentWorkers <= 4, `Active workers never exceeded budget: ${stats.maxConcurrentWorkers} <= 4`)
  console.log('PASS combined worker budget enforced: 2 running (2w+2w=4w) and 1 queued under 4w budget')

  // 5. Stopping Pair #1 frees 2w and queues Pair #3 into running
  store.stopPair(pairs[0].id)
  await new Promise((r) => setTimeout(r, 40))

  const statesAfterFree = usePartialKeyCoordinatorStore.getState().jobStates
  assert.equal(statesAfterFree[pairs[0].id]?.status, 'stopped', 'Pair #1 stopped')
  assert.equal(statesAfterFree[pairs[1].id]?.status, 'running', 'Pair #2 still running')
  assert.equal(statesAfterFree[pairs[2].id]?.status, 'running', 'Pair #3 transitioned from queued to running')
  assert.equal(statesAfterFree[pairs[2].id]?.workerCount, 2, 'Pair #3 allocated 2 workers')
  assert.ok(usePartialKeyCoordinatorStore.getState().activeWorkers <= 4, 'Active workers remained <= budget 4')
  console.log('PASS freed worker budget auto-promotes queued pair to running')

  // 6. Shared checkpoints & history
  const checkpoints = usePartialKeyCoordinatorStore.getState().savedCheckpoints
  assert.ok(checkpoints[pairs[0].id], 'Pair #1 checkpoint recorded in shared store on stop/update')
  assert.equal(checkpoints[pairs[0].id]?.jobId, pairs[0].id)
  assert.ok(checkpoints[pairs[0].id]?.shards.length > 0, 'Pair #1 checkpoint contains shard offsets')
  console.log('PASS shared checkpoints & history records stored for Pair #1 and Multi-Pair Queue')

  store.stopAll()
  assert.equal(usePartialKeyCoordinatorStore.getState().activeWorkers, 0, 'All workers stopped')
  console.log('\nALL COMBINED COORDINATOR & SHARED BUDGET TESTS PASSED')
}

void run()
