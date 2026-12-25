// components/vault/vanity-exclusions-panel.tsx — Standalone compact UI for vanity address exclusion rules without modifying vanity-panel.tsx
'use client'

import React, { useEffect, useState } from 'react'
import { Ban, Plus, Trash2 } from 'lucide-react'
import { loadStoredVanityExclusions, saveStoredVanityExclusions } from '@/lib/vanity-exclusion-digest'
import {
  MAX_EXCLUSION_MAX_REPEAT, MAX_VANITY_EXCLUSION_RULES, MIN_EXCLUSION_MAX_REPEAT,
  validateVanityExclusions, type VanityExclusionRule, type VanityExclusionRuleKind,
} from '@/lib/vanity-exclusions'

const RULE_KINDS: readonly VanityExclusionRuleKind[] = ['prefix', 'suffix', 'contains']

export interface VanityExclusionsPanelProps {
  readonly initialRules?: readonly VanityExclusionRule[]
  readonly initialMaxRepeat?: number | null
  readonly onChange?: (rules: readonly VanityExclusionRule[], maxRepeat: number | null) => void
}

export const VanityExclusionsPanel = ({
  initialRules, initialMaxRepeat = null, onChange,
}: VanityExclusionsPanelProps): React.ReactElement => {
  const [rules, setRules] = useState<VanityExclusionRule[]>(() => (initialRules ? [...initialRules] : []))
  const [maxRepeatInput, setMaxRepeatInput] = useState<string>(initialMaxRepeat !== null ? String(initialMaxRepeat) : '')
  const [kind, setKind] = useState<VanityExclusionRuleKind>('contains')
  const [valueInput, setValueInput] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initialRules !== undefined) return
    const loaded = loadStoredVanityExclusions()
    if (loaded.rules) setRules([...loaded.rules])
    if (loaded.maxRepeat !== undefined && loaded.maxRepeat !== null) setMaxRepeatInput(String(loaded.maxRepeat))
  }, [initialRules])

  const commit = (nextRules: VanityExclusionRule[], nextRepeatRaw: string): boolean => {
    const trimmedRepeat = nextRepeatRaw.trim()
    const maxRepeat = trimmedRepeat === '' ? null : Number(trimmedRepeat)
    const check = validateVanityExclusions({ rules: nextRules, maxRepeat })
    if (!check.valid) { setError(check.errors[0] ?? 'Invalid exclusion rule.'); return false }
    setError(null)
    const normalized = check.rules.map((r) => ({ id: r.id, kind: r.kind, value: r.value }))
    setRules(normalized)
    saveStoredVanityExclusions({ rules: normalized, maxRepeat: check.maxRepeat })
    onChange?.(normalized, check.maxRepeat)
    return true
  }

  const handleAddRule = (): void => {
    const trimmed = valueInput.trim()
    if (!trimmed) { setError('Enter at least 1 hex character to exclude.'); return }
    const nextRule: VanityExclusionRule = { id: `excl-${Date.now()}-${rules.length + 1}`, kind, value: trimmed }
    if (commit([...rules, nextRule], maxRepeatInput)) setValueInput('')
  }

  const handleRemoveRule = (id: string | undefined, idx: number): void => {
    commit(rules.filter((r, i) => (id ? r.id !== id : i !== idx)), maxRepeatInput)
  }

  const handleMaxRepeatChange = (raw: string): void => {
    setMaxRepeatInput(raw)
    commit(rules, raw.trim() === '' ? '' : raw)
  }

  const activeCount = rules.length + (maxRepeatInput.trim() !== '' && !error ? 1 : 0)

  return (
    <section aria-label="Vanity Exclusion Rules" className="p-3.5 sm:p-4 rounded-lg border border-slate-800 bg-slate-950/80 space-y-3 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <Ban className="w-4 h-4 text-rose-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100">Exclusion Rules</h2>
          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-slate-700 bg-slate-900 text-slate-300">{activeCount} active</span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">Applies on next run start · max {MAX_VANITY_EXCLUSION_RULES} rules</span>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-[11px] font-mono text-slate-400">
          <span className="block">Rule type</span>
          <select
            aria-label="Exclusion rule type" value={kind}
            onChange={(e) => { const v = e.target.value; if (v === 'prefix' || v === 'suffix' || v === 'contains') setKind(v) }}
            className="min-h-[38px] px-2.5 rounded border border-slate-800 bg-slate-900 text-xs font-mono text-slate-100"
          >
            {RULE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>

        <label className="flex-1 min-w-[160px] space-y-1 text-[11px] font-mono text-slate-400">
          <span className="block">Hex pattern</span>
          <input
            type="text" aria-label="Exclusion hex pattern" value={valueInput}
            onChange={(e) => setValueInput(e.target.value)} placeholder="e.g. dead or 0000"
            className="w-full min-h-[38px] px-2.5 rounded border border-slate-800 bg-slate-900 text-base sm:text-xs font-mono text-slate-100 placeholder-slate-500"
          />
        </label>

        <button
          type="button" onClick={handleAddRule}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-rose-400" /><span>Add</span>
        </button>

        <label className="space-y-1 text-[11px] font-mono text-slate-400">
          <span className="block">Max repeat</span>
          <input
            type="number" min={MIN_EXCLUSION_MAX_REPEAT} max={MAX_EXCLUSION_MAX_REPEAT}
            aria-label="Max consecutive hex repeat" value={maxRepeatInput}
            onChange={(e) => handleMaxRepeatChange(e.target.value)} placeholder="Off"
            className="w-20 min-h-[38px] px-2 rounded border border-slate-800 bg-slate-900 text-base sm:text-xs font-mono text-slate-100 tabular-nums"
          />
        </label>
      </div>

      {error && <p role="alert" className="text-[11px] font-mono text-rose-400">{error}</p>}

      {rules.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {rules.map((r, idx) => (
            <li key={r.id ?? `${r.kind}-${r.value}-${idx}`} className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-800 bg-slate-900 text-[11px] font-mono text-slate-200">
              <span className="text-rose-300 uppercase">{r.kind}</span>
              <span>{r.value}</span>
              <button type="button" aria-label={`Remove ${r.kind} ${r.value}`} onClick={() => handleRemoveRule(r.id, idx)} className="text-slate-400 hover:text-rose-300 cursor-pointer">
                <Trash2 className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
