// components/vault/partial-key-recovery-panel.tsx — Synced Partial Key Recovery workbench with batched-affine workers and 4Hz Live Worker Activity Log
'use client'

import React, { useState } from 'react'
import { FlaskConical, KeyRound, ShieldCheck } from 'lucide-react'
import { DlpAlgorithmLab } from '@/components/vault/dlp-algorithm-lab'
import { PartialKeyRecoveryActivityLog } from '@/components/vault/partial-key-recovery/partial-key-recovery-activity-log'
import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery/partial-key-recovery-grid'
import { PartialKeyRecoveryHistoryPanel } from '@/components/vault/partial-key-recovery/partial-key-recovery-history-panel'
import { PartialKeyRecoveryMatchCard } from '@/components/vault/partial-key-recovery/partial-key-recovery-match-card'
import { PartialKeyRecoveryProgress } from '@/components/vault/partial-key-recovery/partial-key-recovery-progress'
import { PartialKeyRecoveryResumeStrip } from '@/components/vault/partial-key-recovery/partial-key-recovery-resume-strip'
import { PartialKeyRecoveryShards } from '@/components/vault/partial-key-recovery/partial-key-recovery-shards'
import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-recovery/partial-key-start-offset-control'
import { PartialKeyRecoveryStats } from '@/components/vault/partial-key-recovery/partial-key-recovery-stats'
import { PartialKeyRecoveryTargetBar } from '@/components/vault/partial-key-recovery/partial-key-recovery-target-bar'
import { PartialKeyWorkerControl } from '@/components/vault/partial-key-recovery/partial-key-worker-control'
import { usePartialKeyRecovery } from '@/components/vault/use-partial-key-recovery'

export interface PartialKeyRecoveryPanelProps {
  readonly defaultWorkerCount?: number
  readonly maxWorkerCount?: number
  readonly autoSaveMatches?: boolean
  readonly getLiveAutoSaveToggle?: () => boolean
}

export const PartialKeyRecoveryPanel = ({
  defaultWorkerCount = 4,
  maxWorkerCount,
  autoSaveMatches = false,
  getLiveAutoSaveToggle = () => false,
}: PartialKeyRecoveryPanelProps): React.ReactElement => {
  const [subView, setSubView] = useState<'recovery' | 'dlp-lab'>('recovery')
  const rec = usePartialKeyRecovery({
    syncedWorkerCount: defaultWorkerCount,
    maxWorkerCount,
    autoSaveMatches,
    getLiveAutoSaveToggle,
  })
  const isRunningOrPaused = rec.status === 'running' || rec.status === 'paused'

  const handleJumpToMatches = (): void => {
    const el = typeof document !== 'undefined' ? document.getElementById('pkr-matches-section') : null
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="p-3.5 sm:p-5 rounded-lg border border-sky-500/30 bg-slate-950/80 space-y-4 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-100">Partial Key Recovery</h2>
          </div>
          <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-slate-900 border border-slate-800" role="tablist" aria-label="Key Recovery workspace view">
            <button type="button" role="tab" aria-selected={subView === 'recovery'} onClick={() => setSubView('recovery')}
              className={`min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${subView === 'recovery' ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-slate-100'}`}>
              <KeyRound className="w-3.5 h-3.5 shrink-0" /><span>Key Recovery</span>
            </button>
            <button type="button" role="tab" aria-selected={subView === 'dlp-lab'} onClick={() => setSubView('dlp-lab')}
              className={`min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${subView === 'dlp-lab' ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-slate-100'}`}>
              <FlaskConical className="w-3.5 h-3.5 shrink-0" /><span>DLP Algorithm Lab</span>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono">
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" /><span>In-memory keys · zero network search</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className={autoSaveMatches ? 'text-emerald-300' : 'text-amber-300'}>Auto-Save {autoSaveMatches ? 'ON' : 'OFF'}</span>
        </div>
      </div>

      {subView === 'dlp-lab' ? <DlpAlgorithmLab /> : (
        <>
          <PartialKeyRecoveryGrid template={rec.template} granularity={rec.granularity} disabled={isRunningOrPaused} error={rec.parsed.error} onChangeTemplate={rec.setTemplate} />
          <PartialKeyRecoveryStats
            granularity={rec.granularity} maxRepeat={rec.maxRepeat} disabled={isRunningOrPaused}
            onGranularityChange={rec.setGranularity} onMaxRepeatChange={rec.setMaxRepeat}
            parsed={rec.parsed} estimate={rec.estimate}
          />
          <PartialKeyStartOffsetControl
            value={rec.wrapStartOffset} totalCombinations={rec.parsed.totalCombinations}
            disabled={isRunningOrPaused} ariaLabel="Single run start offset"
            onChange={rec.setWrapStartOffset}
          />
          <PartialKeyRecoveryTargetBar
            targetAddress={rec.targetAddress} onTargetAddressChange={rec.setTargetAddress}
            targetPublicKey={rec.targetPublicKey} onTargetPublicKeyChange={rec.setTargetPublicKey}
            targetTxHash={rec.targetTxHash} onTargetTxHashChange={rec.setTargetTxHash}
            isResolvingTx={rec.isResolvingTx} txResolveError={rec.txResolveError} onResolveTxHash={rec.resolveTxHash}
            contiguousRange={rec.contiguousRange} engineSelection={rec.engineSelection} disabled={isRunningOrPaused}
          />

      <PartialKeyWorkerControl
        value={rec.selectedWorkers}
        max={rec.maxWorkers}
        ariaLabel="Single run workers"
        label="Workers"
        hint={isRunningOrPaused ? 'Applies on next start' : rec.resumedWorkers !== null ? `Resumed (${rec.resumedWorkers})` : undefined}
        onChange={rec.setSelectedWorkerCount}
      />

      {rec.errorMsg && <p role="alert" className="text-xs font-mono text-rose-400">{rec.errorMsg}</p>}

      {!isRunningOrPaused && rec.activeResumeRecord && (
        <div id="pkr-resume-strip" className="scroll-mt-4">
          <PartialKeyRecoveryResumeStrip
            record={rec.activeResumeRecord}
            awaitsTemplatePaste={rec.templateUnavailableForResume}
            templateSignatureMatches={rec.resumeSignatureMatches}
            disabled={!rec.parsed.isValid || rec.isTargetInvalid}
            activeElsewhere={rec.isActiveResumeLocked}
            onResumeNext={(record, force) => rec.launchPool(true, record, force)}
            onRestartZero={() => rec.launchPool(false)}
            onClearCheckpoint={(id) => rec.clearCheckpoint(id)}
          />
        </div>
      )}

      <PartialKeyRecoveryProgress
        status={rec.status}
        startDisabled={!rec.parsed.isValid || rec.isTargetInvalid}
        hasMatchingSavedOffset={Boolean(rec.activeResumeRecord && rec.resumeSignatureMatches)}
        savedTestedCount={rec.activeResumeRecord?.testedCount ?? 0}
        testedCount={rec.testedCount}
        totalCombinations={rec.parsed.totalCombinations}
        evaluatedOffsetCount={rec.evaluatedOffsetCount}
        ratePerSec={rec.ratePerSec}
        elapsedMs={rec.elapsedMs}
        etaSeconds={rec.estimate?.estimatedSeconds ?? 0}
        onStart={() => rec.launchPool(false)}
        onResumeSaved={() => rec.launchPool(true)}
        onPause={rec.handlePause}
        onResume={rec.handleResume}
        onCancel={rec.handleCancel}
        onClearSaved={() => rec.clearCheckpoint()}
      />

      <PartialKeyRecoveryActivityLog
        snapshot={rec.workerLog.snapshot}
        onTogglePauseLog={rec.workerLog.toggleLogPause}
        onClearLog={rec.workerLog.clearLog}
        onJumpToMatches={handleJumpToMatches}
      />

      {rec.matches.length > 0 && (
        <section id="pkr-matches-section" className="space-y-2 scroll-mt-4">
          <h3 className="text-xs font-semibold text-emerald-300">Recovered Matches ({rec.matches.length})</h3>
          {rec.matches.map((m) => (
            <PartialKeyRecoveryMatchCard
              key={m.id}
              match={m}
              onResolveSecret={rec.resolveSecret}
              onSaveMatch={rec.saveMatchManually}
            />
          ))}
        </section>
      )}

      <PartialKeyRecoveryHistoryPanel
        history={rec.historyStore.history} wallets={rec.wallets} liveRunId={rec.historyStore.liveRunId}
        syncState={rec.historyStore.syncState} syncError={rec.historyStore.syncError}
        templateSyncFailed={rec.historyStore.templateSyncFailed} isLoadingRemote={rec.historyStore.isLoadingRemote}
        notice={rec.historyStore.notice} disabled={isRunningOrPaused}
        onSyncNow={() => { void rec.historyStore.syncNow(false) }}
        onResumeRecord={(record, force) => { void rec.loadHistoryRun(record, 'resume', force) }}
        onLoadRerunRecord={(record) => { void rec.loadHistoryRun(record, 'rerun') }}
        onDeleteRecord={(id) => { void rec.historyStore.deleteRun(id) }}
      />

      <PartialKeyRecoveryShards shards={rec.shards} />
        </>
      )}
    </div>
  )
}
