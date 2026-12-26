// components/vault/vanity-progress-banner.tsx — Compact cumulative session & all-time Vanity key counter backed by vanity_progress_log
'use client'

import React, { useEffect, useState } from 'react'
import { Activity, Database } from 'lucide-react'
import {
  formatVanityCumulativeLabel,
  getSharedVanityProgressReporter,
  type VanityProgressSnapshot,
} from '@/lib/vanity-progress-client'

export interface VanityProgressBannerProps {
  readonly className?: string
}

export const VanityProgressBanner = ({
  className = '',
}: VanityProgressBannerProps): React.ReactElement => {
  const [snap, setSnap] = useState<VanityProgressSnapshot>(() =>
    getSharedVanityProgressReporter().getSnapshot(),
  )

  useEffect(() => {
    const reporter = getSharedVanityProgressReporter()
    setSnap(reporter.getSnapshot())
    const unsubscribe = reporter.subscribe(() => {
      setSnap(reporter.getSnapshot())
    })
    void reporter.hydrate()
    return unsubscribe
  }, [])

  const summaryLabel = formatVanityCumulativeLabel(snap.sessionKeys, snap.allTimeKeys)
  const exactTitle = [
    `Session: ${snap.sessionKeys.toLocaleString('en-US')} keys`,
    `All-time: ${snap.allTimeKeys.toLocaleString('en-US')} keys`,
  ].join(' · ')

  return (
    <section
      aria-label="Vanity cumulative key progress"
      className={`px-3.5 py-2 rounded-lg border border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums ${className}`.trim()}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="text-slate-400">Cumulative Vanity Counter:</span>
        <strong
          data-testid="vanity-cumulative-progress"
          title={exactTitle}
          className="text-slate-100 truncate"
        >
          {summaryLabel}
        </strong>
      </div>

      <div className="flex items-center gap-3 text-[11px] text-slate-400">
        <span>
          Session:{' '}
          <span className="text-sky-300">
            {snap.sessionKeys.toLocaleString('en-US')}
          </span>
        </span>
        <span className="text-slate-600" aria-hidden="true">·</span>
        <span>
          All-time:{' '}
          <span className="text-emerald-300">
            {snap.allTimeKeys.toLocaleString('en-US')}
          </span>
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${
            snap.synced
              ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-300'
              : 'border-slate-700 bg-slate-950 text-slate-400'
          }`}
        >
          <Database className="w-3 h-3 shrink-0" />
          <span>{snap.synced ? 'Logged' : 'Session local'}</span>
        </span>
      </div>

      <p className="w-full text-[11px] font-sans text-slate-500">
        Cumulative key count log only (vanity_progress_log) — zero block locks or range claims on 2^256 space.
      </p>
    </section>
  )
}
