// components/vault/partial-key-worker-control.tsx — Reusable worker-count control clamped to [1, max] session limit
'use client'

import React from 'react'
import { Cpu, Minus, Plus } from 'lucide-react'

export interface PartialKeyWorkerControlProps {
  readonly value: number
  readonly min?: number
  readonly max: number
  readonly ariaLabel: string
  readonly label?: string
  readonly hint?: string
  readonly compact?: boolean
  readonly disabled?: boolean
  readonly onChange: (next: number) => void
}

const clampValue = (raw: number, min: number, max: number): number => {
  const safeMax = Math.max(min, Math.floor(max))
  if (!Number.isFinite(raw)) return safeMax
  return Math.max(min, Math.min(safeMax, Math.floor(raw)))
}

export const PartialKeyWorkerControl = ({
  value,
  min = 1,
  max,
  ariaLabel,
  label = 'Workers',
  hint,
  compact = false,
  disabled = false,
  onChange,
}: PartialKeyWorkerControlProps): React.ReactElement => {
  const safeMax = Math.max(min, Math.floor(max))
  const current = clampValue(value, min, safeMax)

  const handleStep = (delta: number): void => {
    onChange(clampValue(current + delta, min, safeMax))
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const parsed = Number.parseInt(e.target.value, 10)
    if (Number.isNaN(parsed)) return
    onChange(clampValue(parsed, min, safeMax))
  }

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1 font-mono text-[11px]" title={hint ?? `Workers (${min}-${safeMax})`}>
        <Cpu className="w-3 h-3 text-sky-400 shrink-0" />
        <button
          type="button"
          aria-label={`Decrease ${ariaLabel}`}
          disabled={disabled || current <= min}
          onClick={() => handleStep(-1)}
          className="inline-flex items-center justify-center w-6 h-6 rounded border border-slate-700 bg-slate-950 text-slate-300 disabled:opacity-40 cursor-pointer"
        >
          <Minus className="w-3 h-3" />
        </button>
        <input
          type="number"
          min={min}
          max={safeMax}
          value={current}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={handleInputChange}
          className="w-9 h-6 text-center rounded border border-slate-700 bg-slate-950 text-[11px] font-mono text-slate-100 tabular-nums [appearance:textfield]"
        />
        <button
          type="button"
          aria-label={`Increase ${ariaLabel}`}
          disabled={disabled || current >= safeMax}
          onClick={() => handleStep(1)}
          className="inline-flex items-center justify-center w-6 h-6 rounded border border-slate-700 bg-slate-950 text-slate-300 disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
        </button>
        <span className="text-[10px] text-slate-500">/{safeMax}w</span>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md border border-slate-800 bg-slate-900/70 text-xs font-mono">
      <div className="flex items-center gap-1.5 text-slate-300">
        <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span>{label}</span>
        <span className="text-[11px] text-slate-500">({min}-{safeMax} max)</span>
        {hint && <span className="text-[11px] text-sky-300">· {hint}</span>}
      </div>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Decrease ${ariaLabel}`}
          disabled={disabled || current <= min}
          onClick={() => handleStep(-1)}
          className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded border border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <input
          type="number"
          min={min}
          max={safeMax}
          value={current}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={handleInputChange}
          className="w-14 min-h-[36px] px-1.5 text-center rounded border border-slate-700 bg-slate-950 text-base sm:text-xs font-mono text-slate-100 tabular-nums"
        />
        <button
          type="button"
          aria-label={`Increase ${ariaLabel}`}
          disabled={disabled || current >= safeMax}
          onClick={() => handleStep(1)}
          className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded border border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="text-slate-300 whitespace-nowrap">
          {current} {current === 1 ? 'core' : 'cores'} · {current} {current === 1 ? 'shard' : 'shards'}
        </span>
      </div>
    </div>
  )
}
