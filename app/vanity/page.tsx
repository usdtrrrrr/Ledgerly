// app/vanity/page.tsx — Vanity address generator page with SheetRoutingToggle and VanityPanel
import React from 'react'
import { SheetRoutingToggle } from '@/components/vault/sheet-routing-toggle'
import { VanityExclusionsPanel } from '@/components/vault/vanity-exclusions-panel'
import { VanityPanel } from '@/components/vault/vanity-panel'
import { VanityProgressBanner } from '@/components/vault/vanity-progress-banner'

export default function VanityPage(): React.ReactElement {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-100">Vanity Address Generator</h1>
          <p className="text-xs text-slate-400">
            Client-side Web Worker vanity search for EVM hex and Base58 (BTC / SOL / TRX)
          </p>
        </div>
        <SheetRoutingToggle compact />
      </div>
      <VanityProgressBanner />
      <VanityPanel />
      <VanityExclusionsPanel />
    </div>
  )
}
