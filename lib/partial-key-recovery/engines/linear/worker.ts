// lib/partial-key-recovery/worker.ts — Dedicated Web Worker for batched-affine Partial Key Recovery (250ms progress + safe address samples)
import { createTemplateBatchStepper } from './batch-stepper'
import { stepLogicalSlice } from './step-logical'
import { startBsgsSearch, type BsgsRunnerHandle } from '../bsgs/bsgs-runner'
import { indexToFillIn } from '../../enumerator'
import { findContiguousBlankRange } from '../kangaroo/kangaroo-math'
import { startKangarooWalker, type KangarooWalkerHandle } from '../kangaroo/kangaroo-walker'
import { parseKeyTemplate } from '../../key-template'
import type { BlankSlot, KeyGranularity } from '../../recovery-types'
import { normalizeStartOffset } from '../../sharding'
import { normalizeTargetAddressInput } from '../../target-normalizer'
import type {
  PartialKeyRecoveryLogSample, PartialKeyRecoveryWorkerMessage,
  PartialKeyWorkerStartBsgsCmd, PartialKeyWorkerStartKangarooCmd,
} from '../../worker-types'

const BATCH_SIZE = 4096, PROGRESS_INTERVAL_MS = 250, MAX_MESSAGES_PER_SEC_CAP = 4

export interface PartialKeyWorkerStartCmd {
  readonly type: 'start'
  readonly template: string
  readonly granularity: KeyGranularity
  readonly shardIndex: number
  readonly totalShards: number
  readonly startIndex: string
  readonly endIndex: string
  readonly startOffset: string
  readonly wrapStartOffset?: string
  readonly maxRepeat?: number | null
  readonly targetAddress?: string
  readonly matchAddresses?: readonly string[]
}

export type PartialKeyWorkerCommand =
  | PartialKeyWorkerStartCmd | PartialKeyWorkerStartKangarooCmd | PartialKeyWorkerStartBsgsCmd
  | { readonly type: 'pause' } | { readonly type: 'resume' } | { readonly type: 'stop' }

let isRunning = false, isPaused = false, loopTimer: ReturnType<typeof setTimeout> | null = null
let shardIndex = 0, endIndex = BigInt(0), currentOffset = BigInt(0), wrapShift = BigInt(0), totalCombs = BigInt(0)
let testedCount = 0, skippedCount = 0, startTimeMs = 0, pausedAccumMs = 0, pauseStartedMs = 0, lastProgressMs = 0, msgWindowStartMs = 0, msgWindowCount = 0
let stepperRef: ReturnType<typeof createTemplateBatchStepper> | null = null
let activeSlots: readonly BlankSlot[] = []
let kangarooRef: KangarooWalkerHandle | null = null, bsgsRef: BsgsRunnerHandle | null = null
let latestSample: PartialKeyRecoveryLogSample | null = null

const emit = (msg: PartialKeyRecoveryWorkerMessage): void => {
  const now = performance.now()
  if (now - msgWindowStartMs >= 1000) { msgWindowStartMs = now; msgWindowCount = 0 }
  if (msg.type === 'progress' && msgWindowCount >= MAX_MESSAGES_PER_SEC_CAP) return
  msgWindowCount += 1; globalThis.postMessage(msg)
}

const emitProgress = (): void => {
  const now = performance.now()
  const elapsedMs = Math.max(1, Math.round(now - startTimeMs - pausedAccumMs))
  const ratePerSec = Math.round((testedCount * 1000) / elapsedMs)
  const sampleToSend = latestSample; latestSample = null
  emit({ type: 'progress', shardIndex, testedCount, currentOffset: currentOffset.toString(), elapsedMs, ratePerSec, ...(skippedCount > 0 ? { skippedCount } : {}), ...(sampleToSend ? { latestSample: sampleToSend } : {}) })
  lastProgressMs = now
}
const clearLoop = (): void => { if (loopTimer) { clearTimeout(loopTimer); loopTimer = null } }

const runBatch = (): void => {
  if (!isRunning || isPaused || !stepperRef) return
  try {
    const res = stepLogicalSlice(stepperRef.stepSlice, currentOffset, endIndex, BATCH_SIZE, wrapShift, totalCombs, (hit) => {
      testedCount += 1
      emit({ type: 'match', shardIndex, foundKey: hit.privateKey, derivedAddress: hit.address, index: hit.index.toString(), testedCount })
    })
    const uncountedSteps = res.stepsDone + res.skippedCount - (res.stoppedOnTarget ? 1 : 0)
    if (res.skippedCount > 0) skippedCount += res.skippedCount
    if (uncountedSteps > 0) testedCount += uncountedSteps
    currentOffset = res.nextOffset
    if (res.latestAddress && res.latestIndex !== null) {
      latestSample = { address: res.latestAddress, offset: res.latestIndex.toString(), timeMs: Date.now(), fillIn: indexToFillIn(res.latestIndex, activeSlots) }
    }
    if (res.stoppedOnTarget) {
      isRunning = false; emitProgress(); emit({ type: 'finished', shardIndex, testedCount, finalOffset: currentOffset.toString(), found: true }); return
    }
    if (currentOffset >= endIndex) {
      isRunning = false; emitProgress(); emit({ type: 'finished', shardIndex, testedCount, finalOffset: currentOffset.toString(), found: false }); return
    }
    if (performance.now() - lastProgressMs >= PROGRESS_INTERVAL_MS) emitProgress()
    if (isRunning && !isPaused) loopTimer = setTimeout(runBatch, 0)
  } catch (err: unknown) {
    isRunning = false; emit({ type: 'error', message: err instanceof Error ? err.message : 'Recovery worker step failed' })
  }
}

globalThis.onmessage = (e: MessageEvent<PartialKeyWorkerCommand>): void => {
  const cmd = e.data
  if (cmd.type === 'stop') {
    if (bsgsRef) { bsgsRef.stop(); bsgsRef = null; return }
    if (kangarooRef) { kangarooRef.stop(); kangarooRef = null; return }
    isRunning = false; isPaused = false; clearLoop(); emitProgress(); return
  }
  if (cmd.type === 'pause') {
    if (bsgsRef) { bsgsRef.pause(); return }
    if (kangarooRef) { kangarooRef.pause(); return }
    if (!isRunning || isPaused) return
    isPaused = true; pauseStartedMs = performance.now(); clearLoop(); emitProgress(); return
  }
  if (cmd.type === 'resume') {
    if (bsgsRef) { bsgsRef.resume(); return }
    if (kangarooRef) { kangarooRef.resume(); return }
    if (!isRunning || !isPaused) return
    if (pauseStartedMs > 0) { pausedAccumMs += Math.max(0, performance.now() - pauseStartedMs); pauseStartedMs = 0 }
    isPaused = false; lastProgressMs = performance.now(); runBatch(); return
  }
  clearLoop()
  if (bsgsRef) { bsgsRef.stop(); bsgsRef = null }
  if (kangarooRef) { kangarooRef.stop(); kangarooRef = null }
  if (cmd.type === 'start-bsgs') {
    isRunning = false
    const parsedBsgs = parseKeyTemplate(cmd.template, cmd.granularity)
    if (!parsedBsgs.isValid) { emit({ type: 'error', message: parsedBsgs.error ?? 'Invalid template' }); return }
    bsgsRef = startBsgsSearch({
      targetPublicKey: cmd.targetPublicKey, range: findContiguousBlankRange(parsedBsgs),
      onProgress: (p) => globalThis.postMessage({ type: 'bsgs-progress', ...p }),
      onMatch: (sol, totalSteps) => globalThis.postMessage({ type: 'match', shardIndex: 0, foundKey: sol.privateKeyHex, derivedAddress: sol.derivedAddress, index: sol.scalarX.toString(), testedCount: totalSteps }),
      onFinished: (found, totalSteps) => { bsgsRef = null; globalThis.postMessage({ type: 'finished', shardIndex: 0, testedCount: totalSteps, finalOffset: parsedBsgs.totalCombinations.toString(), found }) },
      onError: (message) => { bsgsRef = null; emit({ type: 'error', message }) },
    })
    return
  }
  if (cmd.type === 'start-kangaroo') {
    isRunning = false
    kangarooRef = startKangarooWalker(cmd, (dp) => globalThis.postMessage(dp), (prog) => globalThis.postMessage(prog))
    return
  }
  const parsed = parseKeyTemplate(cmd.template, cmd.granularity)
  if (!parsed.isValid) { emit({ type: 'error', message: parsed.error ?? 'Invalid template' }); return }
  const addrCheck = normalizeTargetAddressInput(cmd.targetAddress ?? '')
  if (!addrCheck.isValid) { emit({ type: 'error', message: addrCheck.error ?? 'Invalid target address' }); return }
  shardIndex = cmd.shardIndex
  const startIdx = BigInt(cmd.startIndex)
  endIndex = BigInt(cmd.endIndex)
  const reqOff = BigInt(cmd.startOffset)
  currentOffset = reqOff >= startIdx && reqOff <= endIndex ? reqOff : startIdx
  totalCombs = parsed.totalCombinations
  wrapShift = normalizeStartOffset(cmd.wrapStartOffset, totalCombs)
  const normTarget = addrCheck.kind === 'address' ? addrCheck.normalized : undefined
  activeSlots = parsed.slots
  stepperRef = createTemplateBatchStepper(parsed, normTarget, cmd.matchAddresses, cmd.maxRepeat)
  testedCount = 0; skippedCount = 0; pausedAccumMs = 0; pauseStartedMs = 0; latestSample = null
  startTimeMs = performance.now(); lastProgressMs = startTimeMs; msgWindowStartMs = startTimeMs; msgWindowCount = 0
  isPaused = false; isRunning = true
  if (currentOffset >= endIndex) {
    isRunning = false; emit({ type: 'finished', shardIndex, testedCount: 0, finalOffset: currentOffset.toString(), found: false }); return
  }
  runBatch()
}
