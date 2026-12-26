// components/vault/partial-key-start-offset-control.tsx — Reusable Start / Middle / End + percent or absolute offset control with wrap-around note
'use client'

import React, { useMemo, useState } from 'react'
import { Compass } from 'lucide-react'
import {
  computePercentFromStartOffset,
  computeStartOffsetFromPercent,
  normalizeStartOffset,
} from '@/lib/partial-key-recovery'

export interface PartialKeyStartOffsetControlProps {
  readonly value: string
  readonly totalCombinations: bigint
  readonly disabled?: boolean
  readonly compact?: boolean
  readonly ariaLabel?: string
  readonly onChange: (nextOffset: string) => void
}

type InputMode = 'percent' | 'absolute'

export const PartialKeyStartOffsetControl = ({
  value,
  totalCombinations,
  disabled = false,
  compact = false,
  ariaLabel = 'Start offset',
  onChange,
}: PartialKeyStartOffsetControlProps): React.ReactElement => {
  const [mode, setMode] = useState<InputMode>('percent')
  const offsetBig = useMemo(() => normalizeStartOffset(value, totalCombinations), [value, totalCombinations])
  const pct = useMemo(() => computePercentFromStartOffset(offsetBig, totalCombinations), [offsetBig, totalCombinations])
  const maxOffset = totalCombinations > BigInt(1) ? totalCombinations - BigInt(1) : BigInt(0)

  const handlePreset = (kind: 'start' | 'middle' | 'end'): void => {
    if (disabled) return
    if (kind === 'start') { onChange('0'); return }
    if (kind === 'middle') { onChange(computeStartOffsetFromPercent(50, totalCombinations).toString()); return }
    onChange(maxOffset.toString())
  }

  const handleInputChange = (raw: string): void => {
    if (disabled) return
    const trimmed = raw.trim()
    if (!trimmed) { onChange('0'); return }
    if (mode === 'percent') {
      const n = Number(trimmed)
      if (!Number.isFinite(n)) return
      onChange(computeStartOffsetFromPercent(n, totalCombinations).toString())
      return
    }
    onChange(normalizeStartOffset(trimmed, totalCombinations).toString())
  }

  const inputValue = mode === 'percent' ? String(pct) : offsetBig.toString()
  const btnBase = compact
    ? 'min-h-[32px] px-2 py-0.5 text-[11px] rounded border cursor-pointer disabled:opacity-40'
    : 'min-h-[44px] sm:min-h-[32px] px-2.5 py-1 text-xs rounded border cursor-pointer disabled:opacity-40'

  return (
    <div
      data-testid="pkr-start-offset-control"
      className={compact
        ? 'p-2 rounded border border-slate-800 bg-slate-950/60 space-y-1.5 text-[11px] font-mono'
        : 'p-2.5 rounded-lg border border-slate-800 bg-slate-900/70 space-y-2 text-xs font-mono'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-slate-300 font-sans">
          <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Start offset</span>
        </span>
        <span className="text-[10px] text-slate-400 tabular-nums">
          {offsetBig.toString()} ({pct}%)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => handlePreset('start')}
          aria-label={`${ariaLabel}: Start`}
          className={`${btnBase} ${offsetBig === BigInt(0) ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-semibold' : 'border-slate-800 bg-slate-950 text-slate-300'}`}
        >
          Start
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handlePreset('middle')}
          aria-label={`${ariaLabel}: Middle`}
          className={`${btnBase} ${pct >= 49.5 && pct <= 50.5 && offsetBig > BigInt(0) ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-semibold' : 'border-slate-800 bg-slate-950 text-slate-300'}`}
        >
          Middle
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handlePreset('end')}
          aria-label={`${ariaLabel}: End`}
          className={`${btnBase} ${maxOffset > BigInt(0) && offsetBig === maxOffset ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-semibold' : 'border-slate-800 bg-slate-950 text-slate-300'}`}
        >
          End
        </button>

        <div className="inline-flex rounded border border-slate-800 bg-slate-950 p-0.5 gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode('percent')}
            className={`px-2 py-0.5 text-[10px] rounded cursor-pointer ${mode === 'percent' ? 'bg-slate-800 text-sky-300 font-semibold' : 'text-slate-400'}`}
          >
            %
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode('absolute')}
            className={`px-2 py-0.5 text-[10px] rounded cursor-pointer ${mode === 'absolute' ? 'bg-slate-800 text-sky-300 font-semibold' : 'text-slate-400'}`}
          >
            #
          </button>
        </div>

        <input
          type={mode === 'percent' ? 'number' : 'text'}
          inputMode={mode === 'percent' ? 'decimal' : 'numeric'}
          min={mode === 'percent' ? 0 : undefined}
          max={mode === 'percent' ? 100 : undefined}
          step={mode === 'percent' ? 'any' : undefined}
          disabled={disabled}
          value={inputValue}
          aria-label={`${ariaLabel} ${mode === 'percent' ? 'percent' : 'absolute'}`}
          onChange={(e) => handleInputChange(e.target.value)}
          className={compact
            ? 'w-24 min-h-[32px] px-2 py-0.5 rounded border border-slate-800 bg-slate-950 text-[11px] font-mono text-slate-100 tabular-nums disabled:opacity-40'
            : 'w-28 min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded border border-slate-800 bg-slate-950 text-base sm:text-xs font-mono text-slate-100 tabular-nums disabled:opacity-40'}
        />
      </div>

      <p className="text-[10px] font-sans text-slate-400">
        This does not change the odds, only which part is searched first.
      </p>
    </div>
  )
}
