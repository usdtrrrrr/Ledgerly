// components/vault/partial-key-recovery-history-panel.tsx — Target-grouped Key Recovery history panel with wallet labels and server template sync status
'use client'

import React, { useMemo, useState } from 'react'
import { History, RefreshCw, Search } from 'lucide-react'
import { PartialKeyRecoveryHistoryRow } from '@/components/vault/partial-key-recovery/partial-key-recovery-history-row'
import {
  filterRecoveryHistory, groupRecoveryHistory,
  type RecoveryHistoryFilter, type RecoveryHistoryRecord, type RecoveryHistorySyncState, type WalletLabelLookupItem,
} from '@/lib/partial-key-recovery'

export interface PartialKeyRecoveryHistoryPanelProps {
  readonly history: readonly RecoveryHistoryRecord[]
  readonly wallets: readonly WalletLabelLookupItem[]
  readonly liveRunId: string | null
  readonly nowMs?: number
  readonly syncState: RecoveryHistorySyncState
  readonly syncError: string | null
  readonly templateSyncFailed?: boolean
  readonly isLoadingRemote: boolean
  readonly notice: string | null
  readonly disabled: boolean
  readonly onSyncNow: () => void
  readonly onResumeRecord: (record: RecoveryHistoryRecord, force?: boolean) => void
  readonly onLoadRerunRecord: (record: RecoveryHistoryRecord) => void
  readonly onDeleteRecord: (id: string) => void
}

const FILTERS: ReadonlyArray<{ id: RecoveryHistoryFilter; label: string }> = [
  { id: 'all', label: 'All' }, { id: 'resumable', label: 'Resumable' },
  { id: 'linear', label: 'Linear' }, { id: 'bsgs', label: 'BSGS' }, { id: 'kangaroo', label: 'Kangaroo' },
]

export const PartialKeyRecoveryHistoryPanel = ({
  history, wallets, liveRunId, nowMs, syncState, syncError, templateSyncFailed = false,
  isLoadingRemote, notice, disabled, onSyncNow, onResumeRecord, onLoadRerunRecord, onDeleteRecord,
}: PartialKeyRecoveryHistoryPanelProps): React.ReactElement => {
  const [filter, setFilter] = useState<RecoveryHistoryFilter>('all')
  const [query, setQuery] = useState<string>('')
  const visible = useMemo(() => filterRecoveryHistory(history, filter, query), [history, filter, query])
  const groups = useMemo(() => groupRecoveryHistory(visible, wallets), [visible, wallets])
  const showNotSynced = syncState === 'offline' || templateSyncFailed

  return (
    <section aria-label="Key Recovery Run History" className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2 text-xs">
          <History className="w-4 h-4 text-sky-400 shrink-0" />
          <h3 className="font-semibold text-slate-100">Run History &amp; Checkpoints</h3>
          <span className="font-mono tabular-nums text-slate-400">({history.length})</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          {showNotSynced && (
            <span className="text-amber-300">
              {templateSyncFailed ? 'Not synced · template upload failed' : (syncError ?? 'Not synced')}
            </span>
          )}
          {!showNotSynced && syncState === 'synced' && <span className="text-emerald-400">Synced</span>}
          {!showNotSynced && syncState === 'syncing' && <span className="text-sky-300">Syncing…</span>}
          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncState === 'syncing'}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-200 bg-slate-950 border border-slate-800 hover:border-slate-600 disabled:opacity-50 rounded-md cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            <span>Sync Now</span>
          </button>
        </div>
      </div>

      {notice && <p role="status" className="text-[11px] font-mono text-emerald-300">{notice}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter recovery runs">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`min-h-[44px] sm:min-h-[32px] px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                filter === f.id ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-slate-100 bg-slate-950 border border-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:flex-none sm:w-64 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search preview, address, offset…"
            aria-label="Search recovery run history"
            className="w-full min-h-[44px] sm:min-h-[34px] pl-8 pr-2.5 text-base sm:text-xs font-mono bg-slate-950 border border-slate-800 focus:border-sky-400 rounded-md text-slate-100 placeholder:text-slate-500 outline-none"
          />
        </div>
      </div>

      {isLoadingRemote && history.length === 0 ? (
        <div className="space-y-2 py-2" aria-label="Loading recovery history">
          {[0, 1].map((i) => <div key={i} className="h-10 rounded bg-slate-800/50 animate-pulse" />)}
        </div>
      ) : groups.length === 0 ? (
        <p className="text-xs font-mono text-slate-400 py-4 text-center">
          {history.length === 0
            ? 'No recovery runs recorded yet. Start a search to save progress and history.'
            : 'No runs match the current filter or search.'}
        </p>
      ) : (
        <div className="space-y-3 border-t border-slate-800/80 pt-2.5 max-h-96 overflow-y-auto">
          {groups.map((group) => (
            <div key={group.groupKey} data-group-key={group.groupKey} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-800/70 text-[11px] font-mono">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {group.walletLabel && <span className="font-semibold text-slate-100">{group.walletLabel}</span>}
                  {group.walletLabel && <span className="text-slate-600" aria-hidden="true">·</span>}
                  <span className="text-sky-300">{group.shortTarget}</span>
                </div>
                <span className="text-slate-400 tabular-nums">{group.runs.length} {group.runs.length === 1 ? 'run' : 'runs'}</span>
              </div>
              <div className="divide-y divide-slate-800/60">
                {group.runs.map((run) => (
                  <PartialKeyRecoveryHistoryRow
                    key={run.id} run={run} liveRunId={liveRunId} nowMs={nowMs} disabled={disabled}
                    onResumeRecord={onResumeRecord} onLoadRerunRecord={onLoadRerunRecord} onDeleteRecord={onDeleteRecord}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
