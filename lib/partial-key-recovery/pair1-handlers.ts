// lib/partial-key-recovery/pair1-handlers.ts — Pure live coordinator handler builder for single-run Pair #1
import { computeSpeedEstimate } from './estimates'
import type { RecoveryHistoryStatus } from './history/history-types'
import type { HookRunState, LaunchRunPlan } from './launch-wiring'
import { sumNumberArray } from './launch-wiring'
import type { MultiJobMatch, MultiJobState } from './multi-job/multi-job-types'
import { clearSavedRecoveryProgress } from './storage'
import type { RecoveryWorkerLogSnapshot } from './worker-log'
import type { PartialKeyRecoveryLogSample } from './worker-types'

export interface Pair1HandlerDeps {
  readonly plan: LaunchRunPlan
  readonly st: HookRunState
  readonly totalCombinations: bigint
  readonly effectiveSpeed: number
  readonly uiIntervalMs: number
  readonly handleDiscoveredMatch: (shardIdx: number, keyHex: string, address: string, idx: bigint) => void
  readonly pushShardProgress: (
    idx: number,
    tested: number,
    offset: bigint,
    rate: number,
    tot: { totalTested: number; keysPerSec: number; elapsedMs: number; etaSeconds: number },
    sample?: PartialKeyRecoveryLogSample,
    skippedCount?: number,
  ) => void
  readonly pushBsgsProgress: (
    phase: 'baby' | 'giant',
    built: number,
    total: number,
    gDone: number,
    gMax: number,
    rate: number,
    ms: number,
    kb: number,
  ) => void
  readonly pushKangarooProgress: (jumps: number, rate: number, dpCount: number, elapsedMs: number) => void
  readonly commitSnapshot: (nextStatus: RecoveryHistoryStatus, testedTotal: number, force: boolean) => void
  readonly setTestedCount: (v: number) => void
  readonly setRatePerSec: (v: number) => void
  readonly setElapsedMs: (v: number) => void
  readonly setEvaluatedOffsetCount: (v: bigint) => void
  readonly setErrorMsg: (v: string | null) => void
  readonly setStatus: (v: 'idle' | 'running' | 'paused' | 'stopped' | 'finished') => void
  readonly setRunLogStatus: (status: RecoveryWorkerLogSnapshot['runStatus']) => void
  readonly setLiveRunId: (id: string | null) => void
  readonly setResumedWorkers: (v: number | null) => void
  readonly setSelectedHistoryId: (v: string | null) => void
}

const isUiFlushDue = (state: HookRunState, intervalMs: number): boolean => {
  const now = performance.now()
  if (now - state.lastUiFlush < intervalMs) return false
  state.lastUiFlush = now
  return true
}

export const buildPair1LiveHandlers = (d: Pair1HandlerDeps) => ({
  onMatch: (m: MultiJobMatch): void => {
    d.handleDiscoveredMatch(m.shardIndex, m.foundKey, m.derivedAddress, BigInt(m.index))
  },
  onProgress: (
    si: number,
    sTested: number,
    off: bigint,
    rate: number,
    sample?: { readonly address: string; readonly offset: string; readonly timeMs: number; readonly fillIn?: string },
    skippedCount?: number,
  ): void => {
    d.st.shardTested[si] = sTested
    d.st.shardRates[si] = rate
    d.st.shardOffsets[si] = off
    const sumTested = d.st.baseTested + sumNumberArray(d.st.shardTested)
    const totalRate = sumNumberArray(d.st.shardRates)
    const curElapsed = Date.now() - d.st.runStartMs
    const completed = d.plan.initShards.reduce(
      (acc, sh, i) => acc + ((d.st.shardOffsets[i] ?? sh.startIndex) - sh.startIndex),
      BigInt(0),
    )
    const est = computeSpeedEstimate(d.totalCombinations, completed, totalRate > 0 ? totalRate : d.effectiveSpeed)
    d.pushShardProgress(
      si,
      sTested,
      off,
      rate,
      { totalTested: sumTested, keysPerSec: totalRate, elapsedMs: curElapsed, etaSeconds: est.estimatedSeconds },
      sample,
      skippedCount,
    )
    d.commitSnapshot('running', sumTested, false)
    if (!isUiFlushDue(d.st, d.uiIntervalMs)) return
    d.setTestedCount(sumTested)
    d.setRatePerSec(totalRate)
    d.setElapsedMs(curElapsed)
    d.setEvaluatedOffsetCount(completed)
  },
  onBsgsProgress: (p: {
    readonly phase: 'baby' | 'giant'
    readonly babyStepsBuilt: number
    readonly babyStepsTotal: number
    readonly giantStepsDone: number
    readonly maxGiantSteps: number
    readonly ratePerSec: number
    readonly elapsedMs: number
    readonly estMemoryKb: number
  }): void => {
    const ops = p.babyStepsBuilt + p.giantStepsDone
    d.st.bsgsSteps = ops
    d.st.bsgsMeta = {
      babySteps: p.babyStepsTotal,
      giantStepsDone: p.giantStepsDone,
      maxGiantSteps: p.maxGiantSteps,
      estMemoryKb: p.estMemoryKb,
    }
    d.pushBsgsProgress(
      p.phase,
      p.babyStepsBuilt,
      p.babyStepsTotal,
      p.giantStepsDone,
      p.maxGiantSteps,
      p.ratePerSec,
      p.elapsedMs,
      p.estMemoryKb,
    )
    if (!isUiFlushDue(d.st, d.uiIntervalMs)) return
    d.setTestedCount(ops)
    d.setRatePerSec(p.ratePerSec)
    d.setElapsedMs(p.elapsedMs)
  },
  onKangarooProgress: (jumps: number, rate: number, dp: number): void => {
    const curElapsed = Date.now() - d.st.runStartMs
    d.st.kangarooJumps = jumps
    d.st.kangarooMeta = { expectedSteps: d.plan.kExpected, dpCount: dp, lastRatePerSec: Math.floor(rate) }
    d.pushKangarooProgress(jumps, rate, dp, curElapsed)
    if (!isUiFlushDue(d.st, d.uiIntervalMs)) return
    d.setTestedCount(jumps)
    d.setRatePerSec(rate)
    d.setElapsedMs(curElapsed)
  },
  onJobDone: (doneState: MultiJobState): void => {
    if (doneState.status === 'error') {
      d.setErrorMsg(doneState.error ?? 'Recovery failed')
      d.setStatus('stopped')
      d.setRunLogStatus('stopped')
      d.setLiveRunId(null)
      return
    }
    if (doneState.status === 'stopped') return
    const found = doneState.status === 'matched'
    const finalTested =
      d.st.runEngine === 'kangaroo'
        ? d.st.kangarooJumps
        : d.st.runEngine === 'bsgs'
          ? d.st.bsgsSteps
          : d.st.baseTested + sumNumberArray(d.st.shardTested)
    d.setTestedCount(finalTested)
    d.setRatePerSec(sumNumberArray(d.st.shardRates))
    d.setElapsedMs(Date.now() - d.st.runStartMs)
    if (!found) d.setEvaluatedOffsetCount(d.totalCombinations)
    d.commitSnapshot(found ? 'matched' : 'finished', finalTested, true)
    d.setLiveRunId(null)
    d.setResumedWorkers(null)
    d.setSelectedHistoryId(null)
    d.setStatus('finished')
    d.setRunLogStatus('finished')
    clearSavedRecoveryProgress()
  },
})
