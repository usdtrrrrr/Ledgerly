// components/vault/partial-key-recovery-worker-card.tsx — Memoized per-shard worker card with blank-char preview and 20-event memory-only drawer
'use client'

import React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { PartialKeyRecoverySampleRow } from '@/components/vault/partial-key-recovery/partial-key-recovery-sample-row'
import type { RecoveryShardCardSnapshot, RecoveryWorkerCardStatus } from '@/lib/partial-key-recovery'

export interface PartialKeyRecoveryWorkerCardProps {
  readonly worker: RecoveryShardCardSnapshot
  readonly blankPositionsLabel?: string
  readonly targetAddress?: string
  readonly isExpanded: boolean
  readonly onToggleExpand: (workerId: number) => void
}

const DOT_CLASS_BY_STATUS: Record<RecoveryWorkerCardStatus, string> = {
  idle: 'bg-slate-600',
  warming: 'bg-amber-400 motion-safe:animate-pulse',
  running: 'bg-emerald-400',
  paused: 'bg-sky-400',
  stopped: 'bg-slate-500',
  finished: 'bg-emerald-300',
}

const arePropsEqual = (prev: PartialKeyRecoveryWorkerCardProps, next: PartialKeyRecoveryWorkerCardProps): boolean => {
  if (prev.isExpanded !== next.isExpanded || prev.onToggleExpand !== next.onToggleExpand) return false
  if (prev.blankPositionsLabel !== next.blankPositionsLabel) return false
  if (prev.targetAddress !== next.targetAddress) return false
  const a = prev.worker
  const b = next.worker
  if (a === b) return true
  if (
    a.workerId !== b.workerId || a.state !== b.state || a.speed !== b.speed ||
    a.tries !== b.tries || (a.skippedCount ?? 0) !== (b.skippedCount ?? 0) ||
    a.progressPct !== b.progressPct || a.currentOffset !== b.currentOffset
  ) return false
  if ((a.lastEvent?.id ?? null) !== (b.lastEvent?.id ?? null)) return false
  if (next.isExpanded && (a.events.length !== b.events.length || a.events[0]?.id !== b.events[0]?.id)) return false
  return true
}

const PartialKeyRecoveryWorkerCardInner = ({
  worker,
  blankPositionsLabel = 'Blanks: none',
  targetAddress,
  isExpanded,
  onToggleExpand,
}: PartialKeyRecoveryWorkerCardProps): React.ReactElement => {
  const last = worker.lastEvent
  const speedText = worker.speed > 0 ? `${worker.speed.toLocaleString()}/s` : worker.state

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-md border bg-slate-950/90 ${
        isExpanded ? 'col-span-2 md:col-span-4 border-sky-500/50' : 'border-slate-800 hover:border-slate-700'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggleExpand(worker.workerId)}
        aria-expanded={isExpanded}
        className="w-full min-w-0 p-2.5 text-left space-y-1.5 cursor-pointer block overflow-hidden"
      >
        <div className="flex items-center justify-between gap-1.5 min-w-0 text-[11px] font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100 shrink-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${DOT_CLASS_BY_STATUS[worker.state]}`} />
            <span>{worker.label}</span>
            <span className="text-slate-500 font-normal">· {worker.shardLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-sky-300 truncate">
            <span>{speedText}</span>
            {isExpanded ? <ChevronUp className="w-3 h-3 text-slate-400 shrink-0" /> : <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-400">
          <span className="truncate">{worker.tries.toLocaleString()} tries</span>
          <span className="shrink-0 text-slate-300">{worker.progressPct.toFixed(1)}%</span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-150 motion-reduce:transition-none ${
              worker.state === 'finished' ? 'bg-emerald-400' : worker.state === 'paused' ? 'bg-amber-400' : 'bg-sky-400'
            }`}
            style={{ width: `${Math.max(0, Math.min(100, worker.progressPct))}%` }}
          />
        </div>

        <div
          className="min-w-0 truncate whitespace-nowrap text-[10px] font-mono text-slate-300"
          title={
            last
              ? `${last.fillIn ? `${last.fillIn} · ` : ''}${last.address} · #${last.offset} · ${last.timeText}`
              : (worker.skippedCount ?? 0) > 0
                ? `Skipping repeats (${worker.skippedCount?.toLocaleString()} skipped)`
                : 'Waiting for sample'
          }
        >
          {last ? (
            <>
              {last.fillIn && <span className="text-amber-200">{last.fillIn} · </span>}
              <span className="text-slate-200">{last.address.slice(0, 10)}…{last.address.slice(-4)}</span>
              <span className="text-slate-500"> · </span>
              <span className="text-sky-300">#{last.offset}</span>
              <span className="text-slate-500"> · {last.timeText}</span>
            </>
          ) : (worker.skippedCount ?? 0) > 0 ? (
            <span className="text-amber-300/90">Skipping repeats ({worker.skippedCount?.toLocaleString()} skipped)…</span>
          ) : (
            <span className="text-slate-500">Waiting for sample…</span>
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-slate-800/80 bg-slate-950 px-2.5 py-2 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pb-1">
            <span>Last {worker.events.length} / 20 ({worker.label} · {blankPositionsLabel})</span>
            <span>Chars · Address (tap/copy) · Offset · Time</span>
          </div>
          {worker.events.length === 0 ? (
            <p className="text-[11px] font-mono text-slate-500 py-2 text-center">No samples recorded yet for {worker.label}.</p>
          ) : (
            <div className="max-h-52 overflow-y-auto overflow-x-hidden divide-y divide-slate-900">
              {worker.events.map((ev, idx) => (
                <PartialKeyRecoverySampleRow
                  key={ev.id}
                  event={ev}
                  previousFillIn={worker.events[idx + 1]?.fillIn}
                  targetAddress={targetAddress}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export const PartialKeyRecoveryWorkerCard = React.memo(PartialKeyRecoveryWorkerCardInner, arePropsEqual)
PartialKeyRecoveryWorkerCard.displayName = 'PartialKeyRecoveryWorkerCard'
