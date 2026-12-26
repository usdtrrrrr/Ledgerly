// components/vault/partial-key-recovery-history-row.tsx — Single distinguishable Key Recovery history row with live/stale status and run metrics
'use client'

import React from 'react'
import { Play, RotateCcw, Trash2 } from 'lucide-react'
import {
  computeRunPercentTested,
  formatBlanksAndOffset,
  formatElapsedCompact,
  formatHistoryTimestamp,
  isRecordResumable,
  isRunActiveElsewhereRecently,
  resolveRunDisplayStatus,
  type RecoveryHistoryRecord,
} from '@/lib/partial-key-recovery'

export interface PartialKeyRecoveryHistoryRowProps {
  readonly run: RecoveryHistoryRecord
  readonly liveRunId: string | null
  readonly nowMs?: number
  readonly disabled: boolean
  readonly onResumeRecord: (record: RecoveryHistoryRecord, force?: boolean) => void
  readonly onLoadRerunRecord: (record: RecoveryHistoryRecord) => void
  readonly onDeleteRecord: (id: string) => void
}

const ENGINE_LABEL: Record<RecoveryHistoryRecord['engineMode'], string> = {
  linear: 'Linear',
  bsgs: 'BSGS',
  kangaroo: 'Kangaroo',
}

export const PartialKeyRecoveryHistoryRow = ({
  run,
  liveRunId,
  nowMs,
  disabled,
  onResumeRecord,
  onLoadRerunRecord,
  onDeleteRecord,
}: PartialKeyRecoveryHistoryRowProps): React.ReactElement => {
  const status = resolveRunDisplayStatus(run, liveRunId, nowMs)
  const resumable = isRecordResumable(run)
  const activeElsewhere = isRunActiveElsewhereRecently(run, liveRunId, nowMs)
  const percent = computeRunPercentTested(run)
  const blanksOffset = formatBlanksAndOffset(run)
  const engine = ENGINE_LABEL[run.engineMode]
  const workers = `${run.workerCount} ${run.workerCount === 1 ? 'worker' : 'workers'}`
  const matches = `${run.matchCount} ${run.matchCount === 1 ? 'match' : 'matches'}`
  const elapsed = formatElapsedCompact(run.elapsedMs)
  const dateLabel = formatHistoryTimestamp(run.updatedAt)

  return (
    <div
      data-run-id={run.id}
      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
    >
      <div className="space-y-0.5 min-w-0 font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className={`font-semibold ${status.cls}`}>{status.label}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-200">{engine}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-300">{workers}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-sky-300">{percent}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-300">{run.testedCount.toLocaleString()} tested</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className={run.matchCount > 0 ? 'text-emerald-400' : 'text-slate-400'}>{matches}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-400">{elapsed}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-400">{dateLabel}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className={run.source === 'synced' ? 'text-emerald-400' : 'text-amber-300'}>
            {run.source === 'synced' ? 'Synced' : 'Not synced'}
          </span>
        </div>
        <p className="text-[11px] text-slate-400 truncate">
          {blanksOffset}
          {activeElsewhere ? ' · Active on another device within 5m' : ''}
        </p>
        {resumable && activeElsewhere && (
          <p role="alert" className="text-[11px] font-sans text-amber-300">
            Force Resume may overwrite another device&apos;s progress on this run.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {resumable && (
          <button
            type="button"
            disabled={disabled || activeElsewhere}
            onClick={() => onResumeRecord(run)}
            title={activeElsewhere ? 'Run was updated elsewhere within the last 5 minutes' : 'Resume from saved shard offsets'}
            className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-200 bg-emerald-950/40 border border-emerald-500/40 hover:bg-emerald-900/40 disabled:opacity-40 rounded cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            <span>Resume</span>
          </button>
        )}
        {resumable && activeElsewhere && !disabled && (
          <button
            type="button"
            onClick={() => onResumeRecord(run, true)}
            title="Override the 5-minute lock and resume anyway"
            className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-100 bg-amber-950/60 border border-amber-500/50 hover:bg-amber-900/60 rounded cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3 h-3" />
            <span>Force Resume</span>
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onLoadRerunRecord(run)}
          title="Load template from server & re-run from 0"
          className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-200 bg-slate-950 border border-slate-800 hover:border-slate-600 disabled:opacity-40 rounded cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Load &amp; Re-run</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDeleteRecord(run.id)}
          aria-label={`Delete run ${run.id}`}
          className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1 px-2 py-1 text-xs text-rose-400 hover:text-rose-300 bg-slate-950 border border-slate-800 hover:border-rose-500/40 disabled:opacity-40 rounded cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="sm:hidden">Delete</span>
        </button>
      </div>
    </div>
  )
}
