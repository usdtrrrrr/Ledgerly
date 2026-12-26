// scripts/test-pkr-max-repeat-worker-log.tsx — Regression test: maxRepeat=2 must advance per-worker tries, leave "warming", and emit real samples
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv } from './test-dom-env'
import { parseKeyTemplate } from '../lib/partial-key-recovery/key-template'
import { createTemplateBatchStepper } from '../lib/partial-key-recovery/engines/linear/batch-stepper'
import { runPartialKeyRecoverySearch } from '../lib/partial-key-recovery/engines/linear/worker-runner'
import { createRecoveryShards } from '../lib/partial-key-recovery/sharding'
import {
  createRecoveryLogState,
  forceRecoveryLogSnapshot,
  pushRecoveryShardProgress,
  resetRecoveryLogForRun,
} from '../lib/partial-key-recovery/worker-log'
import type { PartialKeyRecoveryProgressEvent } from '../lib/partial-key-recovery/worker-types'

const TPL_8_NIBBLE = '0123456789abcdef0123456789abcdef0123456789abcdef01234567________'
const TPL_6_NIBBLE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789______'

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const dom = setupHappyDomEnv({ width: 1024, height: 900 })
  const [{ createRoot }, { PartialKeyRecoveryWorkerCard }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-worker-card'),
  ])

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    // 1. All-repeat leading slice (0..8192 on 8-blank template with maxRepeat=2)
    const p8 = parseKeyTemplate(TPL_8_NIBBLE, 'nibble')
    assert.ok(p8.isValid)
    const shard = { shardIndex: 0, totalShards: 1, startIndex: BigInt(0), endIndex: BigInt(8192), totalKeys: BigInt(8192) }
    const logState = createRecoveryLogState([shard], p8.totalCombinations)
    resetRecoveryLogForRun(logState, [shard], p8.totalCombinations, 'linear', 0, 'Blanks: pos 56–63')

    let midRunState = ''
    let midRunTries = 0
    const progressEvents: PartialKeyRecoveryProgressEvent[] = []
    runPartialKeyRecoverySearch(
      { template: TPL_8_NIBBLE, granularity: 'nibble', shard, startOffset: BigInt(0), maxRepeat: 2 },
      (msg) => {
        if (msg.type !== 'progress') return
        progressEvents.push(msg)
        pushRecoveryShardProgress(
          logState,
          msg.shardIndex,
          msg.testedCount,
          BigInt(msg.currentOffset),
          msg.ratePerSec,
          { totalTested: msg.testedCount, keysPerSec: msg.ratePerSec, elapsedMs: msg.elapsedMs, etaSeconds: 0 },
          msg.latestSample,
          msg.skippedCount,
        )
        if (!midRunState && BigInt(msg.currentOffset) < shard.endIndex) {
          const mid = forceRecoveryLogSnapshot(logState, 500)
          midRunState = mid.workers[0]?.state ?? ''
          midRunTries = mid.workers[0]?.tries ?? 0
        }
      },
    )

    assert.ok(progressEvents.length > 0, 'Worker runner must emit progress events')
    const snap = forceRecoveryLogSnapshot(logState, 1000)
    const w0 = snap.workers[0]
    assert.ok(w0, 'W1 snapshot must exist')
    assert.ok(w0.tries > 0, `W1 tries must be > 0 under maxRepeat=2 (got ${w0.tries})`)
    assert.notEqual(w0.state, 'warming', `W1 state must leave "warming" under maxRepeat=2 (got ${w0.state})`)
    if (midRunState) {
      assert.equal(midRunState, 'running', `W1 mid-run state must be "running" (got ${midRunState})`)
      assert.ok(midRunTries > 0, `W1 mid-run tries must be > 0 (got ${midRunTries})`)
    }
    assert.equal(w0.tries, 8192, `W1 tries should reflect all 8192 scanned/skipped candidates (got ${w0.tries})`)

    await act(async () => {
      root.render(
        <PartialKeyRecoveryWorkerCard
          worker={w0}
          blankPositionsLabel="Blanks: pos 56–63"
          isExpanded={false}
          onToggleExpand={() => {}}
        />,
      )
    })
    assert.ok(!host.textContent?.includes('warming'), `Worker card must not display "warming": ${host.textContent}`)
    assert.ok(!host.textContent?.includes('0 tries'), `Worker card must not display "0 tries": ${host.textContent}`)
    assert.ok(host.textContent?.includes('Skipping repeats (8,192 skipped)'), `Worker card must display skipped count: ${host.textContent}`)
    console.log(`PASS all-repeat maxRepeat=2: W1 state=${w0.state}, tries=${w0.tries}, skipped=${w0.skippedCount}, speed=${w0.speed}/s`)

    // 2. Mixed slice with maxRepeat=1 where chunk end (0x0101ff) is skipped must still return a real sample
    const p6 = parseKeyTemplate(TPL_6_NIBBLE, 'nibble')
    assert.ok(p6.isValid)
    const s6 = createTemplateBatchStepper(p6, undefined, undefined, 1)
    const mixed = s6.stepSlice(BigInt(0x010100), BigInt(0x010200), 256, () => {})
    assert.ok(mixed.stepsDone > 0, `Mixed slice must evaluate non-skipped candidates (stepsDone=${mixed.stepsDone}, skipped=${mixed.skippedCount})`)
    assert.ok(mixed.skippedCount > 0, 'Mixed slice must skip repeat candidates including chunk end 0x0101ff')
    assert.ok(mixed.latestAddress !== null && mixed.latestIndex !== null, 'Mixed slice must broadcast a real sample even when last item is skipped')
    console.log(`PASS mixed maxRepeat=1 sample: stepsDone=${mixed.stepsDone}, skipped=${mixed.skippedCount}, sample=${mixed.latestAddress?.slice(0, 10)}... @ #${mixed.latestIndex}`)

    // 3. 4-worker shard split: W1 starts in all-repeat region, W2-W4 start in active regions
    const shards4 = createRecoveryShards(BigInt(65536), 4)
    const log4 = createRecoveryLogState(shards4, BigInt(65536))
    resetRecoveryLogForRun(log4, shards4, BigInt(65536), 'linear', 0, 'Blanks: pos 56–63')
    const totals = [0, 0, 0, 0]
    for (const sh of shards4) {
      const lim = sh.startIndex + BigInt(4096)
      const subShard = { ...sh, endIndex: lim, totalKeys: BigInt(4096) }
      runPartialKeyRecoverySearch(
        { template: TPL_8_NIBBLE, granularity: 'nibble', shard: subShard, startOffset: sh.startIndex, maxRepeat: 2 },
        (msg) => {
          if (msg.type !== 'progress') return
          totals[msg.shardIndex] = msg.testedCount
          pushRecoveryShardProgress(
            log4,
            msg.shardIndex,
            msg.testedCount,
            BigInt(msg.currentOffset),
            msg.ratePerSec,
            { totalTested: totals.reduce((a, b) => a + b, 0), keysPerSec: msg.ratePerSec, elapsedMs: msg.elapsedMs, etaSeconds: 0 },
            msg.latestSample,
            msg.skippedCount,
          )
        },
      )
    }
    const snap4 = forceRecoveryLogSnapshot(log4, 2000)
    for (const w of snap4.workers) {
      assert.ok(w.tries > 0, `${w.label} tries must be > 0 (got ${w.tries})`)
      assert.notEqual(w.state, 'warming', `${w.label} must leave "warming" (got ${w.state})`)
    }
    console.log(`PASS 4-worker maxRepeat=2: ${snap4.workers.map((w) => `${w.label}=${w.state}/${w.tries}`).join(', ')}`)
    console.log('\nALL MAX-REPEAT WORKER LOG REGRESSION TESTS PASSED')
  } finally {
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
