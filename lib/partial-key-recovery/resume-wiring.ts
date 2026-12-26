// lib/partial-key-recovery/resume-wiring.ts — Pure target checks, resume lookup, snapshot assembly, DOM focus, and history-run planner
import { buildRecoveryHistoryRecord } from './history/history-builder'
import { isRecordResumable } from './history/history-storage'
import type {
  RecoveryBsgsMeta, RecoveryEngineMode, RecoveryHistoryRecord, RecoveryHistoryStatus, RecoveryKangarooMeta,
} from './history/history-types'
import type { KeyGranularity, ParsedKeyTemplate } from './recovery-types'
import {
  detectAndNormalizePubKeyOrTx, normalizePublicKeyInput, normalizeTargetAddressInput, type NormalizedTargetResult,
} from './target-normalizer'
import type { RemoteRecoveryTemplate } from './sync/template-sync'
import { nowVietnamIsoString } from '../time-vn'

export interface PkrTargetChecks {
  readonly addrCheck: NormalizedTargetResult
  readonly secondaryCheck: NormalizedTargetResult
  readonly pubCheck: NormalizedTargetResult
  readonly isTargetInvalid: boolean
}

export const computePkrTargetChecks = (
  targetAddress: string,
  targetPublicKey: string,
  targetTxHash: string,
): PkrTargetChecks => {
  const addrCheck = normalizeTargetAddressInput(targetAddress)
  const secondaryCheck = detectAndNormalizePubKeyOrTx(targetTxHash || targetPublicKey)
  const pubCheck = normalizePublicKeyInput(targetPublicKey)
  return {
    addrCheck,
    secondaryCheck,
    pubCheck,
    isTargetInvalid: !addrCheck.isValid || secondaryCheck.kind === 'invalid' || !pubCheck.isValid,
  }
}

export interface HistoryRunLoadPlan {
  readonly templateUnavailableForResume: boolean
  readonly selectedHistoryId: string | null
  readonly resumedWorkers: number | null
  readonly templateToSet?: string
  readonly testedCount: number
  readonly evaluatedOffsetCount: bigint
  readonly elapsedMs: number
  readonly ratePerSec?: number
  readonly status: 'idle' | 'stopped'
  readonly unDismissId?: string
  readonly notice: string
  readonly focusTargetId: 'pkr-template-input' | 'pkr-resume-strip'
  readonly shouldFocus: boolean
}

export interface HookSnapshotSource {
  readonly shardOffsets: readonly bigint[]
  readonly runStartMs: number
  readonly runCreatedAt: string
  readonly runWorkerCount: number
  readonly runEngine: RecoveryEngineMode
  readonly runMatchCount: number
  readonly kangarooMeta: RecoveryKangarooMeta
  readonly bsgsMeta: RecoveryBsgsMeta
}

export const findActiveResumeRecord = (
  selectedHistoryId: string | null,
  history: readonly RecoveryHistoryRecord[],
  templateSig: string,
  findResumableForSignature: (sig: string) => RecoveryHistoryRecord | null,
): RecoveryHistoryRecord | null => {
  if (selectedHistoryId) {
    const picked = history.find((r) => r.id === selectedHistoryId)
    if (picked && isRecordResumable(picked)) return picked
  }
  return templateSig ? findResumableForSignature(templateSig) : null
}

export const doesResumeSignatureMatch = (
  activeResumeRecord: RecoveryHistoryRecord | null,
  parsed: ParsedKeyTemplate,
  templateSig: string,
  granularity: KeyGranularity,
): boolean =>
  Boolean(
    activeResumeRecord &&
    parsed.isValid &&
    templateSig === activeResumeRecord.templateSignature &&
    granularity === activeResumeRecord.granularity &&
    parsed.totalCombinations.toString() === activeResumeRecord.totalCombinations,
  )

export const buildHookSnapshotRecord = (input: {
  readonly id: string | null; readonly parsed: ParsedKeyTemplate; readonly templateSig: string
  readonly nextStatus: RecoveryHistoryStatus; readonly testedTotal: number; readonly runState: HookSnapshotSource
  readonly addrNormalized: string; readonly pubNormalized: string; readonly secondaryCheck: NormalizedTargetResult
  readonly wrapStartOffset?: string; readonly maxRepeat?: number | null
}): RecoveryHistoryRecord | null => {
  if (!input.id || !input.parsed.isValid || !input.templateSig) return null
  const { runState } = input
  return buildRecoveryHistoryRecord({
    id: input.id, createdAt: runState.runCreatedAt || nowVietnamIsoString(), parsed: input.parsed,
    templateSignature: input.templateSig, engineMode: runState.runEngine, status: input.nextStatus,
    workerCount: runState.runWorkerCount, shardOffsets: runState.shardOffsets, testedCount: input.testedTotal,
    elapsedMs: Math.max(0, Date.now() - runState.runStartMs), matchCount: runState.runMatchCount,
    targetAddress: input.addrNormalized || undefined, targetPublicKey: input.pubNormalized || undefined,
    targetTxHash: input.secondaryCheck.kind === 'tx-hash' ? input.secondaryCheck.normalized : undefined,
    kangarooMeta: runState.runEngine === 'kangaroo' ? runState.kangarooMeta : undefined,
    bsgsMeta: runState.runEngine === 'bsgs' ? runState.bsgsMeta : undefined,
    wrapStartOffset: input.wrapStartOffset, maxRepeat: input.maxRepeat,
  })
}

export const focusDomElement = (id: string, focus: boolean): void => {
  if (typeof document === 'undefined') return
  const run = (): void => {
    const el = document.getElementById(id)
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    if (focus && el instanceof HTMLElement) el.focus()
  }
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
  else run()
}

export const planHistoryRunLoad = (input: {
  readonly record: RecoveryHistoryRecord
  readonly mode: 'resume' | 'rerun'
  readonly remoteTpl: RemoteRecoveryTemplate | null
  readonly parsed: ParsedKeyTemplate
  readonly templateSig: string
  readonly granularity: KeyGranularity
}): HistoryRunLoadPlan => {
  const { record, mode, remoteTpl, parsed, templateSig, granularity } = input
  if (mode === 'rerun') {
    return {
      templateUnavailableForResume: !remoteTpl,
      selectedHistoryId: null,
      resumedWorkers: null,
      templateToSet: remoteTpl ? remoteTpl.rawTemplate : undefined,
      testedCount: 0,
      evaluatedOffsetCount: BigInt(0),
      elapsedMs: 0,
      ratePerSec: 0,
      status: 'idle',
      notice: remoteTpl
        ? 'Loaded template from server · ready to re-run from 0'
        : 'Template unavailable on server · paste matching 64-hex template above to re-run',
      focusTargetId: 'pkr-template-input',
      shouldFocus: true,
    }
  }
  const alreadyMatches = Boolean(
    parsed.isValid &&
    templateSig === record.templateSignature &&
    granularity === record.granularity &&
    parsed.totalCombinations.toString() === record.totalCombinations,
  )
  if (remoteTpl || alreadyMatches) {
    return {
      templateUnavailableForResume: !remoteTpl,
      unDismissId: record.id,
      selectedHistoryId: record.id,
      resumedWorkers: record.workerCount,
      ratePerSec: 0,
      templateToSet: remoteTpl ? remoteTpl.rawTemplate : undefined,
      testedCount: record.testedCount,
      evaluatedOffsetCount: BigInt(record.evaluatedCount || '0'),
      elapsedMs: record.elapsedMs,
      status: 'stopped',
      notice: `Checkpoint loaded · ${record.testedCount.toLocaleString()} tested, locked to ${record.workerCount} ${record.workerCount === 1 ? 'shard' : 'shards'}`,
      focusTargetId: 'pkr-resume-strip',
      shouldFocus: false,
    }
  }
  return {
    templateUnavailableForResume: !remoteTpl,
    unDismissId: record.id,
    selectedHistoryId: record.id,
    resumedWorkers: record.workerCount,
    ratePerSec: 0,
    testedCount: 0,
    evaluatedOffsetCount: BigInt(0),
    elapsedMs: 0,
    status: 'idle',
    notice: 'Template unavailable on server · paste matching 64-hex template above to unlock Resume Next',
    focusTargetId: 'pkr-template-input',
    shouldFocus: true,
  }
}
