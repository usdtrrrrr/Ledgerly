// lib/partial-key-recovery/history-grouping.ts — Group Partial Key Recovery history by normalized target with wallet labels, stale detection, and row metrics
import { computeBigIntPercent } from '../storage'
import { canonicalTargetKey } from '../target-normalizer'
import { getOrCreatePkrDeviceId } from './history-session'
import type { RecoveryHistoryRecord } from './history-types'

export const STALE_RUNNING_MS = 5 * 60 * 1000

export interface WalletLabelLookupItem {
  readonly address: string
  readonly label: string
}

export interface RecoveryHistoryGroup {
  readonly groupKey: string
  readonly targetKind: 'address' | 'public-key' | 'tx-hash' | 'none'
  readonly targetValue: string
  readonly shortTarget: string
  readonly walletLabel: string | null
  readonly runs: readonly RecoveryHistoryRecord[]
  readonly latestUpdatedMs: number
}

export interface RecoveryDisplayStatus {
  readonly label: string
  readonly cls: string
  readonly isStale: boolean
  readonly isLiveHere: boolean
}

export const formatShortTarget = (val: string): string => {
  if (!val) return 'No target (own wallets)'
  if (val.length <= 16) return val
  return `${val.slice(0, 8)}…${val.slice(-6)}`
}

export const formatElapsedCompact = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

export const formatHistoryTimestamp = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().replace('T', ' ').slice(0, 16)
}

export const resolveRecordTarget = (
  record: RecoveryHistoryRecord,
): { key: string; kind: RecoveryHistoryGroup['targetKind']; value: string } => {
  const addr = canonicalTargetKey(record.targetAddress)
  if (addr) return { key: `addr:${addr}`, kind: 'address', value: addr }
  const pub = canonicalTargetKey(record.targetPublicKey)
  if (pub) return { key: `pub:${pub}`, kind: 'public-key', value: pub }
  const tx = canonicalTargetKey(record.targetTxHash)
  if (tx) return { key: `tx:${tx}`, kind: 'tx-hash', value: tx }
  return { key: 'none:own-wallets', kind: 'none', value: '' }
}

export const groupRecoveryHistory = (
  runs: readonly RecoveryHistoryRecord[],
  wallets: readonly WalletLabelLookupItem[],
): RecoveryHistoryGroup[] => {
  const labelByAddr = new Map<string, string>()
  for (const w of wallets) {
    const k = canonicalTargetKey(w.address)
    if (k && w.label.trim()) labelByAddr.set(k, w.label.trim())
  }
  const byKey = new Map<string, {
    targetKind: RecoveryHistoryGroup['targetKind']
    targetValue: string
    runs: RecoveryHistoryRecord[]
    latestUpdatedMs: number
  }>()

  for (const run of runs) {
    const t = resolveRecordTarget(run)
    const ms = Date.parse(run.updatedAt) || 0
    const existing = byKey.get(t.key)
    if (existing) {
      existing.runs.push(run)
      if (ms > existing.latestUpdatedMs) existing.latestUpdatedMs = ms
    } else {
      byKey.set(t.key, {
        targetKind: t.kind,
        targetValue: t.value,
        runs: [run],
        latestUpdatedMs: ms,
      })
    }
  }

  return Array.from(byKey.entries())
    .map(([groupKey, g]) => ({
      groupKey,
      targetKind: g.targetKind,
      targetValue: g.targetValue,
      shortTarget: formatShortTarget(g.targetValue),
      walletLabel: g.targetKind === 'address' ? (labelByAddr.get(g.targetValue) ?? null) : null,
      runs: g.runs,
      latestUpdatedMs: g.latestUpdatedMs,
    }))
    .sort((a, b) => b.latestUpdatedMs - a.latestUpdatedMs)
}

export const isRunActiveElsewhereRecently = (
  run: RecoveryHistoryRecord,
  liveRunId: string | null,
  nowMs: number = Date.now(),
  currentDeviceId: string | null = getOrCreatePkrDeviceId(),
): boolean => {
  if (run.status !== 'running') return false
  if (liveRunId && run.id === liveRunId) return false
  if (currentDeviceId && run.updatedByDeviceId && run.updatedByDeviceId === currentDeviceId) return false
  const updatedMs = Date.parse(run.updatedAt)
  if (!Number.isFinite(updatedMs)) return false
  return nowMs - updatedMs < STALE_RUNNING_MS
}

export const resolveRunDisplayStatus = (
  run: RecoveryHistoryRecord,
  liveRunId: string | null,
  nowMs: number = Date.now(),
): RecoveryDisplayStatus => {
  if (run.status === 'running') {
    if (liveRunId && run.id === liveRunId) {
      return { label: 'Running here', cls: 'text-sky-300', isStale: false, isLiveHere: true }
    }
    const updatedMs = Date.parse(run.updatedAt)
    const isStale = !Number.isFinite(updatedMs) || nowMs - updatedMs >= STALE_RUNNING_MS
    if (isStale) {
      return { label: 'Stale', cls: 'text-amber-300', isStale: true, isLiveHere: false }
    }
    return { label: 'Running', cls: 'text-sky-300', isStale: false, isLiveHere: false }
  }
  if (run.status === 'paused') return { label: 'Paused', cls: 'text-amber-300', isStale: false, isLiveHere: false }
  if (run.status === 'stopped') return { label: 'Stopped', cls: 'text-slate-300', isStale: false, isLiveHere: false }
  if (run.status === 'finished') return { label: 'Finished', cls: 'text-emerald-300', isStale: false, isLiveHere: false }
  return { label: 'Match Found', cls: 'text-emerald-400', isStale: false, isLiveHere: false }
}

export const computeRunPercentTested = (run: RecoveryHistoryRecord): string => {
  try {
    const total = BigInt(run.totalCombinations || '0')
    if (total <= BigInt(0)) return '0.0%'
    const evalRaw = run.engineMode === 'linear' ? BigInt(run.evaluatedCount || '0') : BigInt(Math.max(0, run.testedCount))
    return `${computeBigIntPercent(evalRaw > total ? total : evalRaw, total).toFixed(1)}%`
  } catch {
    return '0.0%'
  }
}

export const formatBlanksAndOffset = (run: RecoveryHistoryRecord): string => {
  const unit = run.granularity === 'byte' ? 'byte' : 'hex'
  const offsetText = run.engineMode === 'linear'
    ? (run.overallNextStartIndex !== null ? `Next ${run.overallNextStartIndex}` : 'Complete')
    : run.engineMode === 'bsgs'
      ? `${run.bsgsMeta?.babySteps?.toLocaleString() ?? run.testedCount.toLocaleString()} baby`
      : `${run.kangarooMeta?.dpCount ?? 0} DPs`
  return `${run.maskedPreview.replace(/^64 hex · /, '') || unit} · ${offsetText}`
}
