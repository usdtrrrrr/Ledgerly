// components/vault/partial-key-recovery-route-client.tsx — Dedicated /recover/partial-key workbench hosting single-run and multi-pair panels
'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { PartialKeyMultiPairPanel } from '@/components/vault/partial-key-recovery/partial-key-multi-pair-panel'
import { PartialKeyRecoveryPanel } from '@/components/vault/partial-key-recovery/partial-key-recovery-panel'
import { readStoredPref, VANITY_AUTO_SAVE_KEY } from '@/lib/autostart-manager'
import { getVanitySessionWorkerCap, type SessionVanityWorkerLimits } from '@/lib/vanity-perf-mode'

export const PartialKeyRecoveryRouteClient = (): React.ReactElement => {
  const [sessionCap, setSessionCap] = useState<SessionVanityWorkerLimits>(() => getVanitySessionWorkerCap())
  const [autoSaveMatches, setAutoSaveMatches] = useState<boolean>(false)

  useEffect(() => {
    const syncCap = (): void => { setSessionCap(getVanitySessionWorkerCap()) }
    syncCap()
    setAutoSaveMatches(readStoredPref(VANITY_AUTO_SAVE_KEY, false))
    window.addEventListener('resize', syncCap)
    return () => window.removeEventListener('resize', syncCap)
  }, [])

  const getLiveAutoSaveToggle = (): boolean => readStoredPref(VANITY_AUTO_SAVE_KEY, false)

  return (
    <div className="space-y-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="text-lg font-semibold text-slate-100">Partial Key Recovery</h1>
          <p className="text-xs text-slate-400">
            Dedicated single-run and multi-pair EVM key recovery with synced templates and dynamic 2²²-key blocks.
          </p>
        </div>
        <Link
          href="/recover"
          className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md border border-slate-800 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
          <span>BIP-39 Seed Recovery</span>
        </Link>
      </div>

      <PartialKeyRecoveryPanel
        defaultWorkerCount={sessionCap.defaultWorkerCount}
        maxWorkerCount={sessionCap.cap}
        autoSaveMatches={autoSaveMatches}
        getLiveAutoSaveToggle={getLiveAutoSaveToggle}
      />

      <PartialKeyMultiPairPanel />
    </div>
  )
}
