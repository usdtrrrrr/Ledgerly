// components/vault/partial-key-recovery-stats.tsx — Granularity selector, known/blank counts, and warning-colored non-blocking combination/ETA note
'use client'

import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { PKR_MAX_REPEAT_VALUES, type KeyGranularity, type KeyRecoverySpeedEstimate, type ParsedKeyTemplate, type PkrMaxRepeat } from '@/lib/partial-key-recovery'

export interface PartialKeyRecoveryStatsProps {
  granularity: KeyGranularity
  maxRepeat?: PkrMaxRepeat | null
  disabled?: boolean
  onGranularityChange: (g: KeyGranularity) => void
  onMaxRepeatChange?: (next: PkrMaxRepeat | null) => void
  parsed: ParsedKeyTemplate
  estimate: KeyRecoverySpeedEstimate | null
}

export const PartialKeyRecoveryStats = ({
  granularity,
  maxRepeat = null,
  disabled = false,
  onGranularityChange,
  onMaxRepeatChange,
  parsed,
  estimate,
}: PartialKeyRecoveryStatsProps): React.ReactElement => {
  const pillCls = (active: boolean): string =>
    `flex-1 min-h-[44px] sm:min-h-[34px] px-2.5 py-1 rounded text-xs transition-colors cursor-pointer disabled:opacity-50 ${
      active ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
    }`

  return (
    <div className="space-y-2.5 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-col gap-1.5">
          <span className="text-[11px] text-slate-400">Granularity</span>
          <div className="inline-flex rounded-md border border-slate-800 bg-slate-950 p-0.5 gap-1">
            <button type="button" disabled={disabled} onClick={() => onGranularityChange('nibble')} className={pillCls(granularity === 'nibble')}>
              Nibble (16)
            </button>
            <button type="button" disabled={disabled} onClick={() => onGranularityChange('byte')} className={pillCls(granularity === 'byte')}>
              Byte (256)
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-col gap-1.5">
          <span className="text-[11px] text-slate-400">Max repeat (blank positions)</span>
          <div role="group" aria-label="Max repeat filter" className="inline-flex rounded-md border border-slate-800 bg-slate-950 p-0.5 gap-0.5">
            <button type="button" disabled={disabled} onClick={() => onMaxRepeatChange?.(null)} className={pillCls(maxRepeat === null)}>
              Off
            </button>
            {PKR_MAX_REPEAT_VALUES.map((n) => (
              <button key={n} type="button" disabled={disabled} onClick={() => onMaxRepeatChange?.(n)} className={pillCls(maxRepeat === n)}>
                {n}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-amber-300/90 leading-snug">
            Assumes the real key has no run of more than {maxRepeat ?? 'N'} identical hex chars in blank positions.
          </p>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 flex flex-col justify-between">
          <span className="text-[11px] text-slate-400">Template Coverage</span>
          <div className="text-base font-mono text-slate-100 tabular-nums">
            {parsed.knownCount} known · {parsed.blankCount} {granularity === 'byte' ? 'blank bytes' : 'blank nibbles'}
          </div>
        </div>
      </div>

      <div
        role="note"
        className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-500/50 bg-amber-950/30 text-amber-200"
      >
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 space-y-0.5 text-xs font-mono">
          <div className="font-semibold text-amber-100 tabular-nums">
            Search Space: {estimate?.formattedCombinations ?? '0'} combinations · Est. ETA:{' '}
            {estimate?.formattedDuration ?? '—'}
          </div>
          <p className="text-[11px] text-amber-300/90">
            Warning note (info only — never blocks Start). Pause at any time to save shard offsets locally without storing keys.
          </p>
        </div>
      </div>
    </div>
  )
}
