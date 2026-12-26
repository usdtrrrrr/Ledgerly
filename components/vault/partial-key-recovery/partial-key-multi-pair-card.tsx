// components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx — Pair card with collapsible template grid, start-offset control, enabled/disabled Start distinction, and worker control
'use client'

import React, { useMemo, useState } from 'react'
import { Eye, EyeOff, Play, RotateCcw, Square, Trash2 } from 'lucide-react'
import { PartialKeyPairTemplateSection } from '@/components/vault/partial-key-recovery/partial-key-pair-template-section'
import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-recovery/partial-key-start-offset-control'
import { PartialKeyWorkerControl } from '@/components/vault/partial-key-recovery/partial-key-worker-control'
import type { MultiPairDraft, PairPatch } from '@/store/partial-key-coordinator'
import {
  computeBigIntPercent, detectAndNormalizePubKeyOrTx, normalizeTargetAddressInput,
  parseKeyTemplate, type MultiJobState, type MultiJobStatus,
} from '@/lib/partial-key-recovery'

export interface PartialKeyMultiPairCardProps {
  readonly pair: MultiPairDraft; readonly index?: number; readonly maxWorkers?: number; readonly state?: MultiJobState
  readonly hasCheckpoint: boolean; readonly canRemove: boolean; readonly ownWalletCount?: number
  readonly onUpdate: (id: string, patch: PairPatch) => void
  readonly onStart: (id: string) => void; readonly onStop: (id: string) => void
  readonly onResume: (id: string) => void; readonly onRemove: (id: string) => void
}

const BADGE_CLASS: Record<MultiJobStatus | 'idle', string> = {
  idle: 'border-slate-700 bg-slate-900 text-slate-400',
  queued: 'border-amber-500/60 bg-amber-950/60 text-amber-200 font-semibold',
  running: 'border-sky-400/70 bg-sky-950/70 text-sky-200 font-semibold',
  paused: 'border-amber-400/60 bg-amber-950/50 text-amber-200 font-semibold',
  stopped: 'border-slate-600 bg-slate-900 text-slate-300',
  finished: 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300',
  matched: 'border-emerald-400 bg-emerald-950/70 text-emerald-200 font-semibold',
  error: 'border-rose-500/50 bg-rose-950/50 text-rose-300',
}
const CARD_CLASS: Record<MultiJobStatus | 'idle', string> = {
  idle: 'border-slate-800 bg-slate-900/60', queued: 'border-amber-500/50 bg-amber-950/15',
  running: 'border-sky-500/60 bg-sky-950/20', paused: 'border-amber-500/40 bg-amber-950/10',
  stopped: 'border-slate-800 bg-slate-900/60', finished: 'border-slate-800 bg-slate-900/60',
  matched: 'border-emerald-500/50 bg-emerald-950/20', error: 'border-rose-500/50 bg-rose-950/20',
}
const START_BASE = 'inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] font-semibold rounded border focus:outline-none focus-visible:outline-none'
const IDLE_START_ENABLED = `${START_BASE} border-sky-400 bg-sky-500 text-slate-950 cursor-pointer`
const IDLE_START_DISABLED = `${START_BASE} border-slate-800 bg-slate-900/60 text-slate-500 opacity-50 cursor-not-allowed`

export const PartialKeyMultiPairCard = ({
  pair, index, maxWorkers = 1, state, hasCheckpoint, canRemove, ownWalletCount = 0, onUpdate, onStart, onStop, onResume, onRemove,
}: PartialKeyMultiPairCardProps): React.ReactElement => {
  const [showKey, setShowKey] = useState<boolean>(false)
  const displayLabel = typeof index === 'number' ? `Pair #${index + 1}` : pair.label
  const parsed = useMemo(() => parseKeyTemplate(pair.template, pair.granularity), [pair.template, pair.granularity])
  const targetCheck = useMemo(() => {
    const t = pair.target.trim()
    if (!t) return { ok: true, label: ownWalletCount > 0 ? `Optional (${ownWalletCount} own wallet${ownWalletCount === 1 ? '' : 's'})` : 'Optional (scan only)', error: '' }
    const addr = normalizeTargetAddressInput(t), sec = detectAndNormalizePubKeyOrTx(t)
    if (addr.isValid && addr.kind === 'address') return { ok: true, label: 'EVM Address', error: '' }
    if (sec.isValid && sec.kind === 'public-key') return { ok: true, label: 'Public Key', error: '' }
    return { ok: false, label: 'Invalid', error: addr.error ?? sec.error ?? 'Enter EVM address or public key' }
  }, [pair.target, ownWalletCount])

  const status: MultiJobStatus | 'idle' = state?.status ?? 'idle'
  const isRunning = status === 'running' || status === 'queued' || status === 'paused'
  const canStart = parsed.isValid && targetCheck.ok
  const totalBig = state?.totalCombinations ? BigInt(state.totalCombinations) : parsed.totalCombinations
  const progressPct = computeBigIntPercent(BigInt(state?.testedCount ?? 0), totalBig)

  return (
    <div data-pair-id={pair.id} data-pair-status={status} className={`p-3 rounded-lg border space-y-2.5 ${CARD_CLASS[status]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span data-pair-label={displayLabel} className="font-semibold text-slate-100">{displayLabel}</span>
          <span className={`px-1.5 py-0.5 text-[10px] rounded border uppercase ${BADGE_CLASS[status]}`}>{status}</span>
          <span data-worker-split={state?.workerCount ?? 0} className="text-[11px] text-sky-300">{state?.workerCount ? `${state.workerCount}w split` : '0w'}</span>
          <PartialKeyWorkerControl
            compact value={pair.workerCount} max={maxWorkers} ariaLabel={`${displayLabel} workers`}
            hint={isRunning ? 'Applies on next start' : `Max ${maxWorkers} workers`}
            onChange={(workerCount) => onUpdate(pair.id, { workerCount })}
          />
          {pair.templateSynced === false && <span className="text-[10px] text-amber-300">Not synced</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isRunning ? (
            <button type="button" data-start-idle="true" disabled={!canStart} onClick={() => onStart(pair.id)} className={canStart ? IDLE_START_ENABLED : IDLE_START_DISABLED}>
              <Play className="w-3 h-3" /><span>Start</span>
            </button>
          ) : (
            <button type="button" onClick={() => onStop(pair.id)} className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] font-semibold rounded bg-rose-600 text-white hover:bg-rose-500 cursor-pointer">
              <Square className="w-3 h-3" /><span>Stop</span>
            </button>
          )}
          {hasCheckpoint && !isRunning && (
            <button type="button" onClick={() => onResume(pair.id)} className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-[11px] rounded border border-sky-500/40 bg-slate-950 text-sky-300 hover:bg-slate-800 cursor-pointer">
              <RotateCcw className="w-3 h-3" /><span>Resume</span>
            </button>
          )}
          {canRemove && (
            <button type="button" aria-label={`Remove ${displayLabel}`} onClick={() => onRemove(pair.id)} className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded border border-slate-800 bg-slate-950 text-slate-400 hover:text-rose-300 cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="space-y-2">
        <PartialKeyPairTemplateSection
          template={pair.template} granularity={pair.granularity} disabled={isRunning} parsed={parsed}
          displayLabel={displayLabel} idPrefix={`pkr-pair-${pair.id}`}
          onChangeTemplate={(template) => onUpdate(pair.id, { template })}
        />
        <PartialKeyStartOffsetControl
          compact value={pair.wrapStartOffset ?? '0'} totalCombinations={parsed.totalCombinations}
          disabled={isRunning} ariaLabel={`${displayLabel} start offset`}
          onChange={(wrapStartOffset) => onUpdate(pair.id, { wrapStartOffset })}
        />
        <div className="space-y-1">
          <input
            type="text" value={pair.target} disabled={isRunning} onChange={(e) => onUpdate(pair.id, { target: e.target.value })}
            placeholder="Target address (0x...) or pubkey (optional)" aria-label={`${displayLabel} target`}
            className="w-full min-h-[44px] md:min-h-[38px] px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-base md:text-xs font-mono text-slate-100 placeholder-slate-500"
          />
          <p className={`text-[10px] font-mono ${targetCheck.error ? 'text-rose-400' : 'text-slate-400'}`}>{targetCheck.error || `Detected: ${targetCheck.label}`}</p>
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
          <span>{(state?.testedCount ?? 0).toLocaleString()} / {totalBig.toString()} tested</span>
          <span>{progressPct.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full bg-sky-400 motion-safe:transition-[width]" style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }} />
        </div>
      </div>
      {state?.error && <p role="alert" className="text-[11px] font-mono text-rose-400">{state.error}</p>}
      {state?.match && (
        <div className="p-2 rounded border border-emerald-500/40 bg-emerald-950/30 text-[11px] font-mono space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-emerald-300 break-all">Match: {state.match.derivedAddress}</span>
            <button type="button" onClick={() => setShowKey((v) => !v)} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-200 cursor-pointer shrink-0">
              {showKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}<span>{showKey ? 'Hide' : 'Reveal'}</span>
            </button>
          </div>
          {showKey && <p className="text-emerald-100 break-all">{state.match.foundKey}</p>}
        </div>
      )}
    </div>
  )
}
