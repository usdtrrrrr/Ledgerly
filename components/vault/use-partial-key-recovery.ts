// components/vault/use-partial-key-recovery.ts — Single-run PKR hook backed by Pair #1 of the shared multi-job coordinator (zero duplicate pools)
'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RecoveryRunStatus } from '@/components/vault/partial-key-recovery/partial-key-recovery-progress'
import { usePartialKeyRecoveryHistory } from '@/components/vault/use-partial-key-recovery-history'
import { usePartialKeyRecoveryLog } from '@/components/vault/use-partial-key-recovery-log'
import { usePartialKeyRecoveryMatches } from '@/components/vault/use-partial-key-recovery-matches'
import { useTxPublicKeyResolver } from '@/components/vault/use-tx-public-key-resolver'
import {
  clearSavedRecoveryProgress, computeSpeedEstimate, computeTemplateSignature, createRecoveryShards,
  findContiguousBlankRange, formatBlankPositionsHeader, isRunActiveElsewhereRecently, normalizeStartOffset,
  parseKeyTemplate, selectRecoveryEngine,
  type KeyGranularity, type PkrMaxRepeat, type RecoveryHistoryRecord, type RecoveryHistoryStatus,
} from '@/lib/partial-key-recovery'
import { buildLaunchRunPlan, createInitialHookRunState, sumNumberArray, type HookRunState } from '@/lib/partial-key-recovery/launch-wiring'
import { resolveSingleRunWorkerLimits } from '@/lib/partial-key-recovery/multi-job/multi-job-types'
import { buildPair1LiveHandlers } from '@/lib/partial-key-recovery/pair1-handlers'
import {
  buildHookSnapshotRecord, computePkrTargetChecks, doesResumeSignatureMatch,
  findActiveResumeRecord, focusDomElement, planHistoryRunLoad,
} from '@/lib/partial-key-recovery/resume-wiring'
import { SINGLE_RUN_PAIR_ID, usePartialKeyCoordinatorStore } from '@/store/partial-key-coordinator'
import { useWalletStore } from '@/store/wallets'

const SAMPLE_TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const BASELINE_SPEED = 250_000, UI_PROGRESS_INTERVAL_MS = 250

export interface UsePartialKeyRecoveryOptions {
  readonly syncedWorkerCount: number; readonly maxWorkerCount?: number; readonly autoSaveMatches: boolean; readonly getLiveAutoSaveToggle: () => boolean
}
export const usePartialKeyRecovery = ({ syncedWorkerCount, maxWorkerCount, autoSaveMatches, getLiveAutoSaveToggle }: UsePartialKeyRecoveryOptions) => {
  const wallets = useWalletStore((s) => s.wallets)
  const txRes = useTxPublicKeyResolver()
  const historyStore = usePartialKeyRecoveryHistory()

  const [template, setTemplate] = useState<string>(SAMPLE_TEMPLATE)
  const [granularity, setGranularity] = useState<KeyGranularity>('nibble')
  const [maxRepeat, setMaxRepeat] = useState<PkrMaxRepeat | null>(null)
  const [wrapStartOffset, setWrapStartOffset] = useState<string>('0')
  const [resumedWorkers, setResumedWorkers] = useState<number | null>(null)
  const [targetAddress, setTargetAddress] = useState<string>('')
  const [status, setStatus] = useState<RecoveryRunStatus>('idle')
  const [testedCount, setTestedCount] = useState<number>(0), [ratePerSec, setRatePerSec] = useState<number>(0)
  const [elapsedMs, setElapsedMs] = useState<number>(0), [evaluatedOffsetCount, setEvaluatedOffsetCount] = useState<bigint>(BigInt(0))
  const [errorMsg, setErrorMsg] = useState<string | null>(null), [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null)
  const [templateUnavailableForResume, setTemplateUnavailableForResume] = useState<boolean>(false)
  const runStateRef = useRef<HookRunState>(createInitialHookRunState())
  const { maxWorkers, syncedWorkersCount } = resolveSingleRunWorkerLimits(syncedWorkerCount, maxWorkerCount)
  const [selectedWorkers, setSelectedWorkersState] = useState<number>(syncedWorkersCount)
  const userPickedWorkersRef = useRef<boolean>(false)
  useEffect(() => { setSelectedWorkersState((prev) => (userPickedWorkersRef.current ? Math.max(1, Math.min(maxWorkers, prev)) : syncedWorkersCount)) }, [maxWorkers, syncedWorkersCount])
  const setSelectedWorkerCount = useCallback((next: number): void => {
    userPickedWorkersRef.current = true
    setSelectedWorkersState(Math.max(1, Math.min(maxWorkers, Math.floor(Number.isFinite(next) ? next : maxWorkers))))
  }, [maxWorkers])
  const activeWorkerCount = resumedWorkers ?? selectedWorkers

  useEffect(() => {
    usePartialKeyCoordinatorStore.getState().syncPair1({
      template, target: targetAddress, granularity, workerCount: selectedWorkers, maxRepeat, wrapStartOffset,
    })
  }, [template, targetAddress, granularity, selectedWorkers, maxRepeat, wrapStartOffset])

  const parsed = useMemo(() => parseKeyTemplate(template, granularity), [template, granularity])
  const contiguousRange = useMemo(() => (parsed.isValid ? findContiguousBlankRange(parsed) : null), [parsed])
  const engineSelection = useMemo(() => selectRecoveryEngine(contiguousRange, txRes.targetPublicKey), [contiguousRange, txRes.targetPublicKey])
  const templateSig = useMemo(() => (parsed.isValid ? computeTemplateSignature(parsed.normalizedTemplate, granularity) : ''), [parsed.isValid, parsed.normalizedTemplate, granularity])
  const activeResumeRecord = useMemo(
    () => findActiveResumeRecord(selectedHistoryId, historyStore.history, templateSig, historyStore.findResumableForSignature),
    [selectedHistoryId, historyStore, templateSig],
  )
  const resumeSignatureMatches = useMemo(
    () => doesResumeSignatureMatch(activeResumeRecord, parsed, templateSig, granularity),
    [activeResumeRecord, parsed, templateSig, granularity],
  )
  const isActiveResumeLocked = Boolean(activeResumeRecord && isRunActiveElsewhereRecently(activeResumeRecord, historyStore.liveRunId))
  const { addrCheck, secondaryCheck, pubCheck, isTargetInvalid } = useMemo(
    () => computePkrTargetChecks(targetAddress, txRes.targetPublicKey, txRes.targetTxHash),
    [targetAddress, txRes.targetPublicKey, txRes.targetTxHash],
  )
  const ownEvmAddresses = useMemo(() => wallets.filter((w) => w.address.startsWith('0x')).map((w) => w.address.toLowerCase()), [wallets])
  const effectiveSpeed = ratePerSec > 0 ? ratePerSec : BASELINE_SPEED * activeWorkerCount
  const shards = useMemo(
    () => (parsed.isValid && parsed.totalCombinations > BigInt(0) ? createRecoveryShards(parsed.totalCombinations, activeWorkerCount) : []),
    [parsed.isValid, parsed.totalCombinations, activeWorkerCount],
  )
  const estimate = useMemo(
    () => (parsed.isValid ? computeSpeedEstimate(parsed.totalCombinations, evaluatedOffsetCount, effectiveSpeed) : null),
    [parsed.isValid, parsed.totalCombinations, evaluatedOffsetCount, effectiveSpeed],
  )
  const normalizedWrapOffset = useMemo(
    () => normalizeStartOffset(wrapStartOffset, parsed.totalCombinations),
    [wrapStartOffset, parsed.totalCombinations],
  )

  const commitSnapshot = useCallback((nextStatus: RecoveryHistoryStatus, testedTotal: number, force: boolean): void => {
    const rec = buildHookSnapshotRecord({
      id: historyStore.activeRunIdRef.current, parsed, templateSig, nextStatus, testedTotal, runState: runStateRef.current,
      addrNormalized: addrCheck.normalized, pubNormalized: pubCheck.normalized, secondaryCheck,
      wrapStartOffset: normalizedWrapOffset > BigInt(0) ? normalizedWrapOffset.toString() : undefined, maxRepeat,
    })
    if (rec) historyStore.commitRecord(rec, { force, rawTemplate: parsed.normalizedTemplate })
  }, [historyStore, parsed, templateSig, addrCheck.normalized, pubCheck.normalized, secondaryCheck, normalizedWrapOffset, maxRepeat])

  const workerLog = usePartialKeyRecoveryLog(shards, parsed.totalCombinations)
  const { syncIdleShards, startRunLog, pushShardProgress, pushKangarooProgress, pushBsgsProgress, recordMatchLog, updateMatchSaveLogState, setRunLogStatus } = workerLog
  const onMatchLogged = useCallback((match: Parameters<typeof recordMatchLog>[0], bump: boolean): void => {
    recordMatchLog(match, bump)
    if (bump) { runStateRef.current.runMatchCount += 1; commitSnapshot('matched', runStateRef.current.baseTested + sumNumberArray(runStateRef.current.shardTested), true) }
  }, [recordMatchLog, commitSnapshot])

  const matchStore = usePartialKeyRecoveryMatches({ getLiveAutoSaveToggle, recordMatchLog: onMatchLogged, updateMatchSaveLogState })
  const { clearSecretsMemory, handleDiscoveredMatch, resetMatchesForRun } = matchStore
  const blankPositionsLabel = useMemo(() => (parsed.isValid ? formatBlankPositionsHeader(parsed.slots) : 'Blanks: none'), [parsed])
  useEffect(() => {
    if (status === 'idle' || status === 'stopped' || status === 'finished') syncIdleShards(shards, parsed.totalCombinations, blankPositionsLabel, addrCheck.normalized || '')
  }, [status, shards, parsed.totalCombinations, blankPositionsLabel, addrCheck.normalized, syncIdleShards])
  useEffect(() => () => { usePartialKeyCoordinatorStore.getState().registerPair1Handlers(null); clearSecretsMemory() }, [clearSecretsMemory])

  const launchPool = useCallback((resumeSaved: boolean, overrideRecord?: RecoveryHistoryRecord, force?: boolean): void => {
    const prep = buildLaunchRunPlan({
      parsed, isTargetInvalid, addrCheck, pubCheck, secondaryCheck, resumeSaved, overrideRecord, force,
      activeResumeRecord, liveRunId: historyStore.liveRunId, templateSig, selectedWorkers, engineSelection, contiguousRange,
    })
    if (!prep.ok) { if (prep.error) setErrorMsg(prep.error); return }
    const { plan } = prep, st = runStateRef.current
    const wrapStr = plan.canUseRec && (overrideRecord ?? activeResumeRecord)?.wrapStartOffset
      ? (overrideRecord ?? activeResumeRecord)?.wrapStartOffset ?? '0'
      : normalizedWrapOffset.toString()
    setErrorMsg(null); setTemplateUnavailableForResume(false)
    if (!plan.canUseRec) { resetMatchesForRun(); setResumedWorkers(null); setSelectedHistoryId(null) }
    else setResumedWorkers(plan.activeWc)

    historyStore.activeRunIdRef.current = plan.runId; historyStore.setLiveRunId(plan.runId)
    st.runCreatedAt = plan.createdAt; st.runWorkerCount = plan.activeWc; st.runEngine = plan.engine
    st.runMatchCount = plan.initMatchCount; st.kangarooJumps = 0; st.kangarooMeta = plan.kangarooMeta
    st.bsgsSteps = 0; st.bsgsMeta = plan.bsgsMeta; st.shardTested = plan.initShards.map(() => 0)
    st.shardRates = plan.initShards.map(() => 0); st.shardOffsets = [...plan.resOffsets]
    st.baseTested = plan.baseTested; st.runStartMs = Date.now() - plan.initElapsed; st.lastUiFlush = 0
    setTestedCount(plan.baseTested); setEvaluatedOffsetCount(plan.initCompleted); setElapsedMs(plan.initElapsed); setRatePerSec(0); setStatus('running')
    startRunLog(plan.initShards, parsed.totalCombinations, plan.engine, plan.kExpected, blankPositionsLabel, addrCheck.normalized || '')
    commitSnapshot('running', plan.baseTested, true)

    const normTarget = addrCheck.normalized || undefined
    const coordStore = usePartialKeyCoordinatorStore.getState()
    coordStore.syncPair1({ template: parsed.normalizedTemplate, target: targetAddress, granularity, workerCount: plan.activeWc, maxRepeat, wrapStartOffset: wrapStr })
    coordStore.registerPair1Handlers(buildPair1LiveHandlers({
      plan, st, totalCombinations: parsed.totalCombinations, effectiveSpeed, uiIntervalMs: UI_PROGRESS_INTERVAL_MS,
      handleDiscoveredMatch, pushShardProgress, pushBsgsProgress, pushKangarooProgress, commitSnapshot,
      setTestedCount, setRatePerSec, setElapsedMs, setEvaluatedOffsetCount, setErrorMsg, setStatus,
      setRunLogStatus, setLiveRunId: historyStore.setLiveRunId, setResumedWorkers, setSelectedHistoryId,
    }))
    const savedShards = plan.canUseRec && (overrideRecord ?? activeResumeRecord)?.shardRanges?.length ? (overrideRecord ?? activeResumeRecord)?.shardRanges : undefined
    coordStore.startPair(SINGLE_RUN_PAIR_ID, undefined, undefined, {
      template: parsed.normalizedTemplate, granularity, workerCount: plan.activeWc,
      targetAddress: normTarget, targetPublicKey: plan.engine === 'kangaroo' || plan.engine === 'bsgs' ? (pubCheck.normalized || undefined) : undefined,
      matchAddresses: normTarget ? undefined : ownEvmAddresses, savedShards, wrapStartOffset: wrapStr, maxRepeat,
    })
  }, [parsed, isTargetInvalid, granularity, addrCheck, pubCheck, secondaryCheck, activeResumeRecord, templateSig, selectedWorkers, engineSelection, contiguousRange, historyStore, blankPositionsLabel, ownEvmAddresses, effectiveSpeed, resetMatchesForRun, startRunLog, commitSnapshot, handleDiscoveredMatch, pushShardProgress, pushBsgsProgress, pushKangarooProgress, setRunLogStatus, targetAddress, normalizedWrapOffset, maxRepeat])

  const handlePause = (): void => { usePartialKeyCoordinatorStore.getState().pausePair(SINGLE_RUN_PAIR_ID); setStatus('paused'); setRunLogStatus('paused'); commitSnapshot('paused', runStateRef.current.baseTested + sumNumberArray(runStateRef.current.shardTested), true) }
  const handleResume = (): void => { usePartialKeyCoordinatorStore.getState().resumePair(SINGLE_RUN_PAIR_ID); setStatus('running'); setRunLogStatus('running'); commitSnapshot('running', testedCount, true) }
  const handleCancel = (): void => { usePartialKeyCoordinatorStore.getState().stopPair(SINGLE_RUN_PAIR_ID); historyStore.setLiveRunId(null); setResumedWorkers(null); setStatus('stopped'); setRunLogStatus('stopped'); commitSnapshot('stopped', runStateRef.current.baseTested + sumNumberArray(runStateRef.current.shardTested), true) }
  const clearCheckpoint = (recordId?: string): void => {
    setResumedWorkers(null); setSelectedHistoryId(null); setTemplateUnavailableForResume(false); clearSavedRecoveryProgress()
    if (status !== 'running' && status !== 'paused') { setTestedCount(0); setEvaluatedOffsetCount(BigInt(0)); setElapsedMs(0); setRatePerSec(0); setStatus('idle') }
    historyStore.clearCheckpointMarker(recordId ?? activeResumeRecord?.id ?? '')
  }
  const loadHistoryRun = async (record: RecoveryHistoryRecord, mode: 'resume' | 'rerun', force?: boolean): Promise<void> => {
    setErrorMsg(null)
    if (mode === 'resume' && !force && isRunActiveElsewhereRecently(record, historyStore.liveRunId)) { historyStore.showNotice('Resume blocked: this run was updated elsewhere within the last 5 minutes.'); return }
    setGranularity(record.granularity); setTargetAddress(record.targetAddress ?? '')
    setWrapStartOffset(record.wrapStartOffset ?? '0'); setMaxRepeat(record.maxRepeat === 1 || record.maxRepeat === 2 || record.maxRepeat === 3 || record.maxRepeat === 4 ? record.maxRepeat : null)
    txRes.setTargetPublicKey(record.targetPublicKey ?? ''); txRes.setTargetTxHash(record.targetTxHash ?? '')
    const remoteTpl = await historyStore.loadRemoteTemplate(record.id)
    const plan = planHistoryRunLoad({ record, mode, remoteTpl, parsed, templateSig, granularity })
    setTemplateUnavailableForResume(plan.templateUnavailableForResume)
    if (plan.unDismissId) historyStore.unDismissCheckpoint(plan.unDismissId)
    setSelectedHistoryId(plan.selectedHistoryId); setResumedWorkers(plan.resumedWorkers)
    if (plan.ratePerSec !== undefined) setRatePerSec(plan.ratePerSec)
    if (plan.templateToSet !== undefined) setTemplate(plan.templateToSet)
    setTestedCount(plan.testedCount); setEvaluatedOffsetCount(plan.evaluatedOffsetCount); setElapsedMs(plan.elapsedMs); setStatus(plan.status)
    historyStore.showNotice(plan.notice); focusDomElement(plan.focusTargetId, plan.shouldFocus)
  }

  return {
    wallets, template, setTemplate, granularity, setGranularity, maxRepeat, setMaxRepeat, wrapStartOffset, setWrapStartOffset,
    workerCount: activeWorkerCount, syncedWorkersCount, selectedWorkers, setSelectedWorkerCount, maxWorkers, autoSaveMatches, resumedWorkers,
    targetAddress, setTargetAddress, isTargetInvalid, status, testedCount, ratePerSec, elapsedMs, evaluatedOffsetCount, matches: matchStore.matches,
    errorMsg, parsed, shards, estimate, activeResumeRecord, resumeSignatureMatches, isActiveResumeLocked, templateUnavailableForResume,
    launchPool, handlePause, handleResume, handleCancel, resolveSecret: matchStore.resolveSecret, saveMatchManually: matchStore.saveMatchManually,
    clearCheckpoint, loadHistoryRun, workerLog, historyStore, targetPublicKey: txRes.targetPublicKey, setTargetPublicKey: txRes.setTargetPublicKey,
    targetTxHash: txRes.targetTxHash, setTargetTxHash: txRes.setTargetTxHash, isResolvingTx: txRes.isResolvingTx, txResolveError: txRes.txResolveError,
    resolveTxHash: txRes.resolveTxHash, contiguousRange, engineSelection, isKangaroo: engineSelection.mode === 'kangaroo', isBsgs: engineSelection.mode === 'bsgs', templateSig,
  }
}
