// components/vault/partial-key-multi-pair-panel.tsx — Multi-pair batch runner panel using createMultiJobCoordinator
'use client'

import React from 'react'
import { Cpu, Layers, Play, Plus, Square } from 'lucide-react'
import { PartialKeyMultiPairCard } from '@/components/vault/partial-key-recovery/partial-key-multi-pair-card'
import { usePartialKeyMultiJobs } from '@/components/vault/use-partial-key-multi-jobs'
import { detectAndNormalizePubKeyOrTx, normalizeTargetAddressInput, parseKeyTemplate } from '@/lib/partial-key-recovery'

export interface PartialKeyMultiPairPanelProps {
  readonly hardwareConcurrency?: number
}

export const PartialKeyMultiPairPanel = ({
  hardwareConcurrency,
}: PartialKeyMultiPairPanelProps): React.ReactElement => {
  const mj = usePartialKeyMultiJobs(hardwareConcurrency)
  const queuedCount = mj.pairs.filter((p) => mj.jobStates[p.id]?.status === 'queued').length
  const runningCount = mj.pairs.filter((p) => mj.jobStates[p.id]?.status === 'running').length
  const usedWorkers = mj.pairs.reduce(
    (sum, p) => (mj.jobStates[p.id]?.status === 'running' ? sum + (mj.jobStates[p.id]?.workerCount ?? 0) : sum),
    0,
  )
  const canStartAll = mj.pairs.length > 0 && mj.pairs.every((p) => {
    if (!parseKeyTemplate(p.template, p.granularity).isValid) return false
    const t = p.target.trim()
    if (!t) return true
    const addr = normalizeTargetAddressInput(t)
    if (addr.isValid && addr.kind === 'address') return true
    const sec = detectAndNormalizePubKeyOrTx(t)
    return sec.isValid && sec.kind === 'public-key'
  })

  return (
    <section
      aria-label="Multi-pair Partial Key Recovery"
      className="p-3.5 sm:p-5 rounded-lg border border-slate-800 bg-slate-950/80 space-y-3.5 text-slate-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-100">Multi-Pair Queue</h2>
          </div>
          <p className="text-xs font-mono text-slate-400 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              <span>Budget: {mj.budget}w ({usedWorkers} active)</span>
            </span>
            <span>·</span>
            <span>{runningCount} running · {queuedCount} queued</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={mj.addPair}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded border border-slate-700 bg-slate-900 text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-sky-400" />
            <span>Add pair</span>
          </button>
          <button
            type="button"
            disabled={!canStartAll || mj.isAllRunning}
            onClick={mj.startAll}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Start all</span>
          </button>
          <button
            type="button"
            disabled={runningCount === 0 && queuedCount === 0 && !mj.isAllRunning}
            onClick={mj.stopAll}
            className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Stop all</span>
          </button>
        </div>
      </div>

      {mj.notice && (
        <p role="status" className="px-3 py-2 rounded border border-emerald-500/40 bg-emerald-950/30 text-xs font-mono text-emerald-200 break-all">
          {mj.notice}
        </p>
      )}

      <div className="space-y-2.5">
        {mj.pairs.map((pair, idx) => (
          <PartialKeyMultiPairCard
            key={pair.id}
            pair={pair}
            index={idx}
            maxWorkers={mj.budget}
            state={mj.jobStates[pair.id]}
            hasCheckpoint={Boolean(mj.savedCheckpoints[pair.id] || pair.savedShards?.length)}
            canRemove={mj.pairs.length > 1}
            onUpdate={mj.updatePair}
            onStart={mj.startPair}
            onStop={mj.stopPair}
            onResume={(id) => { void mj.resumePair(id) }}
            onRemove={mj.removePair}
            ownWalletCount={mj.ownWalletCount}
          />
        ))}
      </div>
    </section>
  )
}
