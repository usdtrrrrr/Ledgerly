// components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx — Dedicated /recover/partial-key single-view Multi-Pair Queue workbench
'use client'

import React from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { PartialKeyMultiPairPanel } from '@/components/vault/partial-key-recovery/partial-key-multi-pair-panel'

export const PartialKeyRecoveryRouteClient = (): React.ReactElement => (
  <div className="space-y-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="space-y-0.5">
        <h1 className="text-lg font-semibold text-slate-100">Partial Key Recovery</h1>
        <p className="text-xs text-slate-400">
          Unified EVM key recovery queue with Pair #1 ready on load, synced templates, Start offset, and dynamic 2²²-key blocks.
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

    <PartialKeyMultiPairPanel />
  </div>
)
