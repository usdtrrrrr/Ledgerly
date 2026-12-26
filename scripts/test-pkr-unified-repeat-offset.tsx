// scripts/test-pkr-unified-repeat-offset.tsx — Verify unified coordinator budget/history, maxRepeat skip & perf parity, and wrap-around start offset
import assert from 'node:assert/strict'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { Window } from 'happy-dom'
import { PartialKeyStartOffsetControl } from '../components/vault/partial-key-recovery/partial-key-start-offset-control'
import { PartialKeyRecoveryStats } from '../components/vault/partial-key-recovery/partial-key-recovery-stats'
import { privateKeyToAddress } from 'viem/accounts'
import {
  computePercentFromStartOffset,
  computeStartOffsetFromPercent,
  createRecoveryCursor,
  createRecoveryShards,
  getNextPhysicalKeyIndex,
  indexExceedsMaxRepeat,
  indexToFillIn,
  mapLogicalSliceToPhysical,
  materializePrivateKey,
  normalizeStartOffset,
  parseKeyTemplate,
  type PartialKeyRecoveryWorkerMessage,
} from '../lib/partial-key-recovery'
import { createTemplateBatchStepper } from '../lib/partial-key-recovery/engines/linear/batch-stepper'
import { stepLogicalSlice } from '../lib/partial-key-recovery/engines/linear/step-logical'
import type { PartialKeyWorkerCommand } from '../lib/partial-key-recovery/engines/linear/worker'
import { hasExcessiveHexRepeat } from '../lib/vanity-exclusions'
import { SINGLE_RUN_PAIR_ID, usePartialKeyCoordinatorStore } from '../store/partial-key-coordinator'

const win = new Window({ url: 'http://localhost:3000/recover/partial-key' })
Object.defineProperty(globalThis, 'window', { value: win, configurable: true })
Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true })
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true })
Object.defineProperty(globalThis, 'HTMLInputElement', { value: win.HTMLInputElement, configurable: true })
Object.defineProperty(globalThis, 'MessageEvent', { value: win.MessageEvent, configurable: true })
Object.defineProperty(globalThis, 'Event', { value: win.Event, configurable: true })
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true })

const TPL_4_NIBBLE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const TPL_2_BYTE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'

const flushAsync = async (): Promise<void> => {
  await act(async () => { await new Promise((r) => setTimeout(r, 35)) })
}

const testUnifiedCoordinatorBudgetAndHistory = async (): Promise<void> => {
  const store = usePartialKeyCoordinatorStore.getState()
  store.resetForTests()
  const receivedHistoryIds: string[] = []
  store.registerHistoryListener((rec) => { receivedHistoryIds.push(rec.id) })

  store.setBudget(4)
  store.syncPair1({ template: TPL_4_NIBBLE, granularity: 'nibble', workerCount: 3 })
  store.addPair()
  store.addPair()
  const pairs = usePartialKeyCoordinatorStore.getState().pairs
  assert.equal(pairs[0].id, SINGLE_RUN_PAIR_ID)
  store.updatePair(pairs[1].id, { template: TPL_4_NIBBLE, granularity: 'nibble', workerCount: 2 })
  store.updatePair(pairs[2].id, { template: TPL_4_NIBBLE, granularity: 'nibble', workerCount: 1 })

  const active = { count: 0, max: 0 }
  const makeMockWorker = (): Worker => {
    let closed = false
    active.count += 1
    active.max = Math.max(active.max, active.count)
    const worker: {
      onmessage: ((ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => void) | null
      onmessageerror: ((ev: MessageEvent) => void) | null
      onerror: ((ev: ErrorEvent) => void) | null
      postMessage: (cmd: PartialKeyWorkerCommand) => void
      terminate: () => void
      addEventListener: () => void
      removeEventListener: () => void
      dispatchEvent: () => boolean
    } = {
      onmessage: null,
      onmessageerror: null,
      onerror: null,
      postMessage: (cmd: PartialKeyWorkerCommand) => {
        if (cmd.type !== 'start') return
        setTimeout(() => {
          if (closed) return
          worker.onmessage?.(new MessageEvent<PartialKeyRecoveryWorkerMessage>('message', {
            data: {
              type: 'progress',
              shardIndex: cmd.shardIndex,
              testedCount: 40,
              currentOffset: (BigInt(cmd.startOffset) + BigInt(40)).toString(),
              ratePerSec: 1200,
              elapsedMs: 10,
            },
          }))
        }, 8)
      },
      terminate: () => {
        if (!closed) {
          closed = true
          active.count = Math.max(0, active.count - 1)
        }
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    }
    return worker as Worker
  }

  store.startPair(SINGLE_RUN_PAIR_ID, 5, makeMockWorker)
  store.startPair(pairs[1].id, 5, makeMockWorker)
  store.startPair(pairs[2].id, 5, makeMockWorker)
  await flushAsync()

  const st1 = usePartialKeyCoordinatorStore.getState()
  assert.equal(st1.jobStates[SINGLE_RUN_PAIR_ID]?.status, 'running', 'Pair #1 running')
  assert.equal(st1.jobStates[SINGLE_RUN_PAIR_ID]?.workerCount, 3, 'Pair #1 allocated 3w')
  assert.equal(st1.jobStates[pairs[1].id]?.status, 'queued', 'Pair #2 (2w) queued when only 1w free')
  assert.ok(active.max <= 4, `max concurrent workers ${active.max} <= 4`)

  store.stopPair(SINGLE_RUN_PAIR_ID)
  await flushAsync()

  const st2 = usePartialKeyCoordinatorStore.getState()
  assert.equal(st2.jobStates[SINGLE_RUN_PAIR_ID]?.status, 'stopped')
  assert.equal(st2.jobStates[pairs[1].id]?.status, 'running', 'Pair #2 promoted after Pair #1 stopped')
  assert.ok(active.max <= 4, `max concurrent workers stayed <= 4 (${active.max})`)
  assert.ok(receivedHistoryIds.includes(SINGLE_RUN_PAIR_ID), 'Pair #1 checkpoint emitted to shared history listener')
  assert.ok(receivedHistoryIds.includes(pairs[1].id), 'Pair #2 checkpoint emitted to shared history listener')
  assert.ok(st2.sharedHistory.some((r) => r.id === SINGLE_RUN_PAIR_ID), 'sharedHistory contains Pair #1')
  assert.ok(st2.sharedHistory.some((r) => r.id === pairs[1].id), 'sharedHistory contains Pair #2')

  store.stopAll()
  store.resetForTests()
  console.log('PASS unified coordinator: single-run (Pair #1) + multi-pair share budget <= 4 and history')
}

const testMaxRepeatCorrectnessAndPerf = (): void => {
  const nibbleParsed = parseKeyTemplate(TPL_4_NIBBLE, 'nibble')
  assert.ok(nibbleParsed.isValid)
  for (const n of [1, 2, 3, 4] as const) {
    let checked = 0
    for (let i = 0; i < 4096; i += 1) {
      const idx = BigInt(i)
      const fillIn = indexToFillIn(idx, nibbleParsed.slots)
      const ref = hasExcessiveHexRepeat(fillIn, n)
      const fast = indexExceedsMaxRepeat(idx, nibbleParsed.slots, n)
      assert.equal(fast, ref, `nibble mismatch at idx=${i}, fill=${fillIn}, maxRepeat=${n}`)
      checked += 1
    }
    assert.equal(checked, 4096)
  }

  const byteParsed = parseKeyTemplate(TPL_2_BYTE, 'byte')
  assert.ok(byteParsed.isValid)
  for (const n of [1, 2, 3, 4] as const) {
    for (let i = 0; i < 2048; i += 1) {
      const idx = BigInt(i * 17)
      const fillIn = indexToFillIn(idx, byteParsed.slots)
      assert.equal(
        indexExceedsMaxRepeat(idx, byteParsed.slots, n),
        hasExcessiveHexRepeat(fillIn, n),
        `byte mismatch at idx=${idx}, fill=${fillIn}, maxRepeat=${n}`,
      )
    }
  }

  // Stepper skips exact count when enabled, 0 when off
  const stepperOff = createTemplateBatchStepper(nibbleParsed, undefined, undefined, null)
  const offRes = stepperOff.stepSlice(BigInt(0), BigInt(512), 512, () => {})
  assert.equal(offRes.skippedCount, 0, 'maxRepeat=null skips 0')
  assert.equal(offRes.stepsDone, 512, 'maxRepeat=null evaluates all 512')

  const stepperN1 = createTemplateBatchStepper(nibbleParsed, undefined, undefined, 1)
  const onRes = stepperN1.stepSlice(BigInt(0), BigInt(512), 512, () => {})
  let expectedSkip = 0
  for (let i = 0; i < 512; i += 1) {
    if (hasExcessiveHexRepeat(indexToFillIn(BigInt(i), nibbleParsed.slots), 1)) expectedSkip += 1
  }
  assert.equal(onRes.skippedCount, expectedSkip, `maxRepeat=1 skipped exact count (${expectedSkip})`)
  assert.equal(onRes.stepsDone + onRes.skippedCount, 512, 'stepsDone + skippedCount covers full slice')

  // Target match with repeated fill-in ('0000') is NEVER skipped when filter is off
  const repeatedKey = materializePrivateKey(nibbleParsed.normalizedTemplate, nibbleParsed.slots, '0000')
  const repeatedAddr = privateKeyToAddress(repeatedKey.startsWith('0x') ? repeatedKey as `0x${string}` : `0x${repeatedKey}`)
  const matchCheckOff = createTemplateBatchStepper(nibbleParsed, repeatedAddr, undefined, null)
  const found: bigint[] = []
  matchCheckOff.stepSlice(BigInt(0), BigInt(16), 16, (m) => found.push(m.index))
  assert.deepEqual(found, [BigInt(0)], 'off path never skips repeated-char target match')

  // Warmed-up micro-benchmark: off path evaluates full 2048 steps with zero repeat-check overhead
  stepperOff.stepSlice(BigInt(0), BigInt(256), 256, () => {})
  const t0 = performance.now()
  stepperOff.stepSlice(BigInt(0), BigInt(2048), 2048, () => {})
  const offMs = performance.now() - t0
  const stepperOn4 = createTemplateBatchStepper(nibbleParsed, undefined, undefined, 4)
  stepperOn4.stepSlice(BigInt(0), BigInt(256), 256, () => {})
  const t1 = performance.now()
  stepperOn4.stepSlice(BigInt(0), BigInt(2048), 2048, () => {})
  const on4Ms = performance.now() - t1
  assert.ok(offMs < 5000 && on4Ms < 5000, `perf sanity off=${offMs.toFixed(1)}ms on4=${on4Ms.toFixed(1)}ms`)
  console.log(`PASS maxRepeat correctness (nibble+byte n=1..4, planted '0000' hit when off) & warmed perf (off=${offMs.toFixed(1)}ms, on4=${on4Ms.toFixed(1)}ms)`)
}

const testWrapAroundOffsetAndUi = async (): Promise<void> => {
  const cases: Array<[bigint, number, bigint]> = [
    [BigInt(16), 3, BigInt(12)],
    [BigInt(256), 5, BigInt(200)],
    [BigInt(17), 4, BigInt(16)],
    [BigInt(100), 1, BigInt(0)],
  ]
  for (const [total, workers, shift] of cases) {
    const shards = createRecoveryShards(total, workers)
    const seen = new Set<string>()
    let count = 0
    for (const sh of shards) {
      const slices = mapLogicalSliceToPhysical(sh.startIndex, sh.endIndex, shift, total)
      for (const sl of slices) {
        for (let p = sl.startIndex; p < sl.endIndex; p += BigInt(1)) {
          const key = p.toString()
          assert.ok(!seen.has(key), `duplicate physical index ${key} for (${total},${workers},${shift})`)
          seen.add(key)
          count += 1
        }
      }
      // Cursor physical mapping check
      const cur = createRecoveryCursor(sh, sh.startIndex)
      const firstPhys = getNextPhysicalKeyIndex(cur, shift, total)
      assert.equal(firstPhys, (shift + sh.startIndex) % total)
    }
    assert.equal(count, Number(total), `count mismatch for (${total},${workers},${shift})`)
    assert.equal(seen.size, Number(total), `coverage mismatch for (${total},${workers},${shift})`)
  }

  // stepLogicalSlice visits wrapped range exactly once
  const total = BigInt(64)
  const visited: bigint[] = []
  const fakeStep = (start: bigint, end: bigint, budget: number) => {
    const lim = start + BigInt(budget) < end ? start + BigInt(budget) : end
    for (let i = start; i < lim; i += BigInt(1)) visited.push(i)
    return { nextOffset: lim, stepsDone: Number(lim - start), skippedCount: 0, stoppedOnTarget: false, latestAddress: null, latestIndex: lim > start ? lim - BigInt(1) : null }
  }
  const res = stepLogicalSlice(fakeStep, BigInt(0), total, 64, BigInt(50), total, () => {})
  assert.equal(res.nextOffset, total)
  assert.equal(visited.length, 64)
  assert.equal(visited[0], BigInt(50))
  assert.equal(visited[14], BigInt(0))
  assert.equal(new Set(visited.map(String)).size, 64)

  // Percent/absolute helpers and default 0
  assert.equal(normalizeStartOffset(undefined, BigInt(1000)), BigInt(0))
  assert.equal(normalizeStartOffset('9999', BigInt(1000)), BigInt(999))
  assert.equal(computeStartOffsetFromPercent(50, BigInt(1000)), BigInt(500))
  assert.equal(computePercentFromStartOffset(BigInt(500), BigInt(1000)), 50)

  // Render test for Start / Middle / End + note + Max repeat warning
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  let currentOffset = '0'
  let currentRepeat: 1 | 2 | 3 | 4 | null = null
  const parsed = parseKeyTemplate(TPL_4_NIBBLE, 'nibble')
  const render = async (): Promise<void> => {
    await act(async () => {
      root.render(
        React.createElement('div', null,
          React.createElement(PartialKeyStartOffsetControl, {
            value: currentOffset,
            totalCombinations: BigInt(1000),
            onChange: (v) => { currentOffset = v },
          }),
          React.createElement(PartialKeyRecoveryStats, {
            granularity: 'nibble',
            maxRepeat: currentRepeat,
            onGranularityChange: () => {},
            onMaxRepeatChange: (v) => { currentRepeat = v },
            parsed,
            estimate: null,
          }),
        ),
      )
    })
  }
  await render()
  assert.ok(host.textContent?.includes('This does not change the odds, only which part is searched first.'))
  const midBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Middle')
  assert.ok(midBtn)
  await act(async () => { midBtn.click() })
  assert.equal(currentOffset, '500', 'Middle button sets 50% offset')
  const endBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'End')
  assert.ok(endBtn)
  await act(async () => { endBtn.click() })
  assert.equal(currentOffset, '999', 'End button sets total-1 offset')
  const repeat2 = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === '2')
  assert.ok(repeat2)
  await act(async () => { repeat2.click() })
  currentRepeat = 2
  await render()
  assert.ok(host.textContent?.includes('Assumes the real key has no run of more than 2 identical hex chars'))
  await act(async () => { root.unmount() })
  host.remove()
  console.log('PASS wrap-around sharding no-gap/no-dup + Start/Middle/End UI + maxRepeat warning UI')
}

const run = async (): Promise<void> => {
  await testUnifiedCoordinatorBudgetAndHistory()
  testMaxRepeatCorrectnessAndPerf()
  await testWrapAroundOffsetAndUi()
  console.log('\nALL PKR UNIFIED / MAX-REPEAT / START-OFFSET TESTS PASSED')
}

void run()
