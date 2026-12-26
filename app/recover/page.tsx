// app/recover/page.tsx — BIP-39 mnemonic recovery workbench page with navigation link to Partial Key Recovery
import React from 'react'
import Link from 'next/link'
import { KeyRound } from 'lucide-react'
import { RecoveryPanel } from '@/components/vault/partial-key-recovery/recovery-panel'

export default function RecoverPage(): React.ReactElement {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end">
        <Link
          href="/recover/partial-key"
          className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md border border-sky-500/40 bg-slate-900 text-xs font-medium text-sky-300 hover:bg-slate-800"
        >
          <KeyRound className="w-3.5 h-3.5 shrink-0" />
          <span>Partial Key Recovery</span>
        </Link>
      </div>
      <RecoveryPanel />
    </div>
  )
}
