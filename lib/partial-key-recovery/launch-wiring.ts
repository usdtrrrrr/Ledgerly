// lib/partial-key-recovery/launch-wiring.ts — Pure launch plan, runtime state initializer, and worker-pool launcher
import { nowVietnamIsoString } from '../time-vn'
import type { EngineSelectionResult } from './engine-selector'
import { computeSpeedEstimate } from './estimates'
import { isRunActiveElsewhereRecently } from './history/history-grouping'
import type { RecoveryBsgsMeta, RecoveryEngineMode, RecoveryHistoryRecord, RecoveryHistoryStatus, RecoveryKangarooMeta } from './history/history-types'
import { startPartialKeyRecoveryPool, type PartialKeyRecoveryPoolHandle } from './pool'
import type { ContiguousBlankRange, KeyGranularity, KeyRecoveryShard, ParsedKeyTemplate } from './recovery-types'
import { createRecoveryShards } from './sharding'
import { clearSavedRecoveryProgress } from './storage'
import type { NormalizedTargetResult } from './target-normalizer'
import type { RecoveryWorkerLogSnapshot } from './worker-log'
import type { PartialKeyRecoveryLogSample } from './worker-types'

export interface LaunchRunPlan {
  readonly canUseRec: boolean; readonly activeWc: number; readonly initShards: KeyRecoveryShard[]; readonly resOffsets: bigint[]
  readonly engine: RecoveryEngineMode; readonly kExpected: number; readonly runId: string; readonly createdAt: string
  readonly initMatchCount: number; readonly baseTested: number; readonly initCompleted: bigint; readonly initElapsed: number
  readonly kangarooMeta: RecoveryKangarooMeta; readonly bsgsMeta: RecoveryBsgsMeta
}

export interface HookRunState {
  shardTested: number[]; shardRates: number[]; shardOffsets: bigint[]; baseTested: number; lastUiFlush: number
  runStartMs: number; runCreatedAt: string; runWorkerCount: number; runEngine: RecoveryEngineMode; runMatchCount: number
  kangarooJumps: number; kangarooMeta: RecoveryKangarooMeta; bsgsSteps: number; bsgsMeta: RecoveryBsgsMeta
}

export const createInitialHookRunState = (): HookRunState => ({
  shardTested: [], shardRates: [], shardOffsets: [], baseTested: 0, lastUiFlush: 0, runStartMs: 0,
  runCreatedAt: '', runWorkerCount: 1, runEngine: 'linear', runMatchCount: 0,
  kangarooJumps: 0, kangarooMeta: { expectedSteps: 0, dpCount: 0, lastRatePerSec: 0 },
  bsgsSteps: 0, bsgsMeta: { babySteps: 0, giantStepsDone: 0, maxGiantSteps: 0, estMemoryKb: 0 },
})

export const sumNumberArray = (nums: readonly number[]): number => nums.reduce((a, b) => a + b, 0)

export const buildLaunchRunPlan = (input: {
  readonly parsed: ParsedKeyTemplate; readonly isTargetInvalid: boolean
  readonly addrCheck: NormalizedTargetResult; readonly pubCheck: NormalizedTargetResult; readonly secondaryCheck: NormalizedTargetResult
  readonly resumeSaved: boolean; readonly overrideRecord?: RecoveryHistoryRecord; readonly activeResumeRecord: RecoveryHistoryRecord | null
  readonly liveRunId: string | null; readonly templateSig: string; readonly selectedWorkers: number
  readonly engineSelection: EngineSelectionResult; readonly contiguousRange: ContiguousBlankRange | null
  readonly force?: boolean
}): { readonly ok: false; readonly error: string | null } | { readonly ok: true; readonly plan: LaunchRunPlan } => {
  const { parsed, isTargetInvalid, addrCheck, pubCheck, secondaryCheck } = input
  if (!parsed.isValid || isTargetInvalid) {
    return { ok: false, error: isTargetInvalid ? (addrCheck.error ?? pubCheck.error ?? secondaryCheck.error ?? 'Invalid target configuration') : null }
  }
  const targetRec = input.resumeSaved ? (input.overrideRecord ?? input.activeResumeRecord) : null
  if (!input.force && targetRec && isRunActiveElsewhereRecently(targetRec, input.liveRunId)) {
    return { ok: false, error: 'Cannot resume: this run was updated elsewhere within the last 5 minutes.' }
  }
  const canUseRec = Boolean(
    targetRec && targetRec.engineMode === 'linear' &&
    targetRec.templateSignature === input.templateSig && targetRec.shardRanges.length === targetRec.workerCount,
  )
  const activeWc = canUseRec && targetRec ? targetRec.workerCount : input.selectedWorkers
  const initShards = createRecoveryShards(parsed.totalCombinations, activeWc)
  const resOffsets = canUseRec && targetRec ? targetRec.shardRanges.map((s) => BigInt(s.currentOffset)) : initShards.map((s) => s.startIndex)
  const engine: RecoveryEngineMode = canUseRec ? 'linear' : input.engineSelection.mode
  const kExpected = engine === 'kangaroo' && input.contiguousRange ? Math.ceil(2 * Math.sqrt(Number(input.contiguousRange.totalCombinations))) : 0
  return {
    ok: true,
    plan: {
      canUseRec, activeWc, initShards, resOffsets, engine, kExpected,
      runId: canUseRec && targetRec ? targetRec.id : `pkr-run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: canUseRec && targetRec ? targetRec.createdAt : nowVietnamIsoString(),
      initMatchCount: canUseRec && targetRec ? targetRec.matchCount : 0,
      baseTested: canUseRec && targetRec ? targetRec.testedCount : 0,
      initCompleted: canUseRec && targetRec ? initShards.reduce((acc, sh, i) => acc + ((resOffsets[i] ?? sh.startIndex) - sh.startIndex), BigInt(0)) : BigInt(0),
      initElapsed: canUseRec && targetRec ? targetRec.elapsedMs : 0,
      kangarooMeta: { expectedSteps: kExpected, dpCount: 0, lastRatePerSec: 0 },
      bsgsMeta: { babySteps: input.engineSelection.babySteps, giantStepsDone: 0, maxGiantSteps: input.engineSelection.maxGiantSteps, estMemoryKb: input.engineSelection.estMemoryKb },
    },
  }
}

const isUiFlushDue = (state: HookRunState, intervalMs: number): boolean => {
  const now = performance.now()
  if (now - state.lastUiFlush < intervalMs) return false
  state.lastUiFlush = now
  return true
}

export interface ExecuteHookLaunchArgs {
  readonly parsed: ParsedKeyTemplate; readonly isTargetInvalid: boolean; readonly granularity: KeyGranularity
  readonly addrCheck: NormalizedTargetResult; readonly pubCheck: NormalizedTargetResult; readonly secondaryCheck: NormalizedTargetResult
  readonly resumeSaved: boolean; readonly overrideRecord?: RecoveryHistoryRecord; readonly activeResumeRecord: RecoveryHistoryRecord | null
  readonly liveRunId: string | null; readonly templateSig: string; readonly selectedWorkers: number
  readonly engineSelection: EngineSelectionResult; readonly contiguousRange: ContiguousBlankRange | null
  readonly blankPositionsLabel: string; readonly ownEvmAddresses: readonly string[]
  readonly effectiveSpeed: number; readonly uiIntervalMs: number
  readonly poolRef: { current: PartialKeyRecoveryPoolHandle | null }
  readonly runStateRef: { readonly current: HookRunState }
  readonly activeRunIdRef: { current: string | null }
  readonly setLiveRunId: (id: string | null) => void
  readonly resetMatchesForRun: () => void
  readonly startRunLog: (shards: readonly KeyRecoveryShard[], total: bigint, mode: RecoveryEngineMode, kExpected: number, label: string, normTarget: string) => void
  readonly commitSnapshot: (nextStatus: RecoveryHistoryStatus, testedTotal: number, force: boolean) => void
  readonly handleDiscoveredMatch: (shardIdx: number, keyHex: string, address: string, idx: bigint) => void
  readonly pushShardProgress: (idx: number, tested: number, offset: bigint, rate: number, tot: { totalTested: number; keysPerSec: number; elapsedMs: number; etaSeconds: number }, s?: PartialKeyRecoveryLogSample, skippedCount?: number) => void
  readonly pushBsgsProgress: (phase: 'baby' | 'giant', built: number, total: number, gDone: number, gMax: number, rate: number, ms: number, kb: number) => void
  readonly pushKangarooProgress: (jumps: number, rate: number, dpCount: number, elapsedMs: number) => void
  readonly setRunLogStatus: (status: RecoveryWorkerLogSnapshot['runStatus']) => void
  readonly setTemplateUnavailableForResume: (v: boolean) => void
  readonly setTestedCount: (v: number) => void; readonly setRatePerSec: (v: number) => void
  readonly setElapsedMs: (v: number) => void; readonly setEvaluatedOffsetCount: (v: bigint) => void
  readonly setResumedWorkers: (v: number | null) => void; readonly setSelectedHistoryId: (v: string | null) => void
  readonly setStatus: (v: 'idle' | 'running' | 'paused' | 'stopped' | 'finished') => void
  readonly setErrorMsg: (v: string | null) => void
}

export const executeHookRecoveryLaunch = (args: ExecuteHookLaunchArgs): void => {
  const prep = buildLaunchRunPlan(args)
  if (!prep.ok) { if (prep.error) args.setErrorMsg(prep.error); return }
  const { plan } = prep, st = args.runStateRef.current
  args.poolRef.current?.stop(); args.setErrorMsg(null); args.setTemplateUnavailableForResume(false)
  if (!plan.canUseRec) { args.resetMatchesForRun(); args.setResumedWorkers(null); args.setSelectedHistoryId(null) }
  else args.setResumedWorkers(plan.activeWc)

  args.activeRunIdRef.current = plan.runId; args.setLiveRunId(plan.runId)
  st.runCreatedAt = plan.createdAt; st.runWorkerCount = plan.activeWc; st.runEngine = plan.engine
  st.runMatchCount = plan.initMatchCount; st.kangarooJumps = 0; st.kangarooMeta = plan.kangarooMeta
  st.bsgsSteps = 0; st.bsgsMeta = plan.bsgsMeta; st.shardTested = plan.initShards.map(() => 0)
  st.shardRates = plan.initShards.map(() => 0); st.shardOffsets = [...plan.resOffsets]
  st.baseTested = plan.baseTested; st.runStartMs = Date.now() - plan.initElapsed; st.lastUiFlush = 0
  args.setTestedCount(plan.baseTested); args.setEvaluatedOffsetCount(plan.initCompleted)
  args.setElapsedMs(plan.initElapsed); args.setRatePerSec(0); args.setStatus('running')
  args.startRunLog(plan.initShards, args.parsed.totalCombinations, plan.engine, plan.kExpected, args.blankPositionsLabel, args.addrCheck.normalized || '')
  args.commitSnapshot('running', plan.baseTested, true)

  const normTarget = args.addrCheck.normalized || undefined
  args.poolRef.current = startPartialKeyRecoveryPool({
    template: args.parsed.normalizedTemplate, granularity: args.granularity, workerCount: plan.activeWc,
    targetAddress: normTarget, targetPublicKey: plan.engine === 'kangaroo' || plan.engine === 'bsgs' ? (args.pubCheck.normalized || undefined) : undefined,
    matchAddresses: normTarget ? undefined : args.ownEvmAddresses, savedOffsets: plan.resOffsets,
    onMatch: args.handleDiscoveredMatch,
    onProgress: (shardIdx, sTested, offset, rate, sample, skippedCount) => {
      st.shardTested[shardIdx] = sTested; st.shardRates[shardIdx] = rate; st.shardOffsets[shardIdx] = offset
      const sumTested = st.baseTested + sumNumberArray(st.shardTested), totalRate = sumNumberArray(st.shardRates)
      const curElapsed = Date.now() - st.runStartMs
      const completed = plan.initShards.reduce((acc, sh, i) => acc + ((st.shardOffsets[i] ?? sh.startIndex) - sh.startIndex), BigInt(0))
      const est = computeSpeedEstimate(args.parsed.totalCombinations, completed, totalRate > 0 ? totalRate : args.effectiveSpeed)
      args.pushShardProgress(shardIdx, sTested, offset, rate, { totalTested: sumTested, keysPerSec: totalRate, elapsedMs: curElapsed, etaSeconds: est.estimatedSeconds }, sample, skippedCount)
      args.commitSnapshot('running', sumTested, false)
      if (!isUiFlushDue(st, args.uiIntervalMs)) return
      args.setTestedCount(sumTested); args.setRatePerSec(totalRate); args.setElapsedMs(curElapsed); args.setEvaluatedOffsetCount(completed)
    },
    onBsgsProgress: (p) => {
      const ops = p.babyStepsBuilt + p.giantStepsDone
      st.bsgsSteps = ops; st.bsgsMeta = { babySteps: p.babyStepsTotal, giantStepsDone: p.giantStepsDone, maxGiantSteps: p.maxGiantSteps, estMemoryKb: p.estMemoryKb }
      args.pushBsgsProgress(p.phase, p.babyStepsBuilt, p.babyStepsTotal, p.giantStepsDone, p.maxGiantSteps, p.ratePerSec, p.elapsedMs, p.estMemoryKb)
      args.commitSnapshot('running', ops, false)
      if (!isUiFlushDue(st, args.uiIntervalMs)) return
      args.setTestedCount(ops); args.setRatePerSec(p.ratePerSec); args.setElapsedMs(p.elapsedMs)
    },
    onKangarooProgress: (jumps, rate, dpCount) => {
      const curElapsed = Date.now() - st.runStartMs
      st.kangarooJumps = jumps; st.kangarooMeta = { expectedSteps: plan.kExpected, dpCount, lastRatePerSec: Math.floor(rate) }
      args.pushKangarooProgress(jumps, rate, dpCount, curElapsed); args.commitSnapshot('running', jumps, false)
      if (!isUiFlushDue(st, args.uiIntervalMs)) return
      args.setTestedCount(jumps); args.setRatePerSec(rate); args.setElapsedMs(curElapsed)
    },
    onFinished: (found) => {
      const finalTested = st.runEngine === 'kangaroo' ? st.kangarooJumps : st.runEngine === 'bsgs' ? st.bsgsSteps : st.baseTested + sumNumberArray(st.shardTested)
      args.setTestedCount(finalTested); args.setRatePerSec(sumNumberArray(st.shardRates)); args.setElapsedMs(Date.now() - st.runStartMs)
      if (!found) args.setEvaluatedOffsetCount(args.parsed.totalCombinations)
      args.commitSnapshot(found ? 'matched' : 'finished', finalTested, true)
      args.setLiveRunId(null); args.setResumedWorkers(null); args.setSelectedHistoryId(null)
      args.setStatus('finished'); args.setRunLogStatus('finished'); clearSavedRecoveryProgress()
    },
    onError: (msg) => {
      args.commitSnapshot('stopped', st.baseTested + sumNumberArray(st.shardTested), true)
      args.setLiveRunId(null); args.setResumedWorkers(null); args.setErrorMsg(msg); args.setStatus('stopped'); args.setRunLogStatus('stopped')
    },
  })
}
