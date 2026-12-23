// components/vault/partial-key-recovery-target-bar.tsx — Dual target bar with shared normalizer, detected input type readout, and auto-routing status
'use client'

import React, { useId, useMemo } from 'react'
import { AlertTriangle, FileText, Key, Loader2 } from 'lucide-react'
import {
  detectAndNormalizePubKeyOrTx, normalizeTargetAddressInput, selectRecoveryEngine,
  type ContiguousBlankRange, type EngineSelectionResult,
} from '@/lib/partial-key-recovery'

export interface PartialKeyRecoveryTargetBarProps {
  readonly targetAddress: string
  readonly onTargetAddressChange: (val: string) => void
  readonly isTargetInvalid?: boolean
  readonly targetPublicKey: string
  readonly onTargetPublicKeyChange: (val: string) => void
  readonly targetTxHash: string
  readonly onTargetTxHashChange: (val: string) => void
  readonly isResolvingTx: boolean
  readonly txResolveError: string | null
  readonly onResolveTxHash: () => void
  readonly contiguousRange: ContiguousBlankRange | null
  readonly engineSelection?: EngineSelectionResult
  readonly disabled?: boolean
}

export const PartialKeyRecoveryTargetBar: React.FC<PartialKeyRecoveryTargetBarProps> = ({
  targetAddress, onTargetAddressChange, isTargetInvalid, targetPublicKey, onTargetPublicKeyChange,
  targetTxHash, onTargetTxHashChange, isResolvingTx, txResolveError, onResolveTxHash,
  contiguousRange, engineSelection, disabled = false,
}) => {
  const txId = useId()
  const addrCheck = useMemo(() => normalizeTargetAddressInput(targetAddress), [targetAddress])
  const secondaryRaw = targetTxHash || targetPublicKey
  const secondaryCheck = useMemo(() => detectAndNormalizePubKeyOrTx(secondaryRaw), [secondaryRaw])
  const addrInvalid = isTargetInvalid ?? !addrCheck.isValid
  const routing = engineSelection ?? selectRecoveryEngine(contiguousRange, targetPublicKey)
  const routeTone = routing.mode === 'bsgs' || routing.mode === 'kangaroo'
    ? 'text-emerald-400'
    : contiguousRange?.isContiguous ? 'text-amber-300' : 'text-slate-400'

  return (
    <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-sky-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-100">Target Configuration</span>
        </div>
        <span className={`text-xs font-mono tabular-nums ${routeTone}`}>{routing.reason}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="pkr-target-address" className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Target EVM Address (Optional)</span>
            {addrCheck.kind === 'address' && <span className="text-[11px] font-mono text-emerald-400">{addrCheck.label}</span>}
            {addrInvalid && <span className="text-[11px] font-mono text-rose-400">Invalid address</span>}
          </label>
          <input
            id="pkr-target-address"
            type="text"
            placeholder="0x... or 40 hex chars (optional)"
            value={targetAddress}
            onChange={(e) => onTargetAddressChange(e.target.value)}
            disabled={disabled}
            className={`w-full min-h-[44px] rounded-md border bg-slate-950 px-3 py-2 text-base font-mono text-slate-100 transition-colors focus:outline-none focus:ring-1 ${
              addrInvalid ? 'border-rose-500 focus:ring-rose-500' : 'border-slate-800 focus:border-sky-400 focus:ring-sky-400'
            }`}
          />
          {addrInvalid && (
            <p role="alert" className="text-xs font-mono text-rose-400">
              {addrCheck.error ?? 'Enter a valid 40-hex EVM address (with or without 0x) or leave blank.'}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor={txId} className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Target Public Key or Outgoing TX Hash</span>
            {secondaryCheck.kind !== 'empty' && (
              <span className={`text-[11px] font-mono ${secondaryCheck.isValid ? 'text-emerald-400' : 'text-rose-400'}`}>
                {secondaryCheck.label}
              </span>
            )}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id={txId}
              type="text"
              placeholder="TX hash (64 hex) or public key (02/03/04…)"
              value={secondaryRaw}
              onChange={(e) => {
                const val = e.target.value
                onTargetTxHashChange(val)
                const detected = detectAndNormalizePubKeyOrTx(val)
                onTargetPublicKeyChange(detected.kind === 'public-key' ? detected.normalized : '')
              }}
              disabled={disabled || isResolvingTx}
              className={`w-full min-h-[44px] rounded-md border bg-slate-950 px-3 py-2 text-base font-mono text-slate-100 transition-colors focus:outline-none focus:ring-1 ${
                secondaryCheck.kind === 'invalid' ? 'border-rose-500 focus:ring-rose-500' : 'border-slate-800 focus:border-sky-400 focus:ring-sky-400'
              }`}
            />
            <button
              type="button"
              onClick={onResolveTxHash}
              disabled={disabled || isResolvingTx || secondaryCheck.kind !== 'tx-hash'}
              className="inline-flex shrink-0 items-center gap-1 min-h-[44px] rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              title="Resolve public key from Ethereum transaction"
            >
              {isResolvingTx ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : (<><FileText className="h-3.5 w-3.5" /><span>Resolve</span></>)}
            </button>
          </div>
          {secondaryCheck.kind === 'invalid' && (
            <p role="alert" className="text-xs font-mono text-rose-400">{secondaryCheck.error}</p>
          )}
        </div>
      </div>

      {txResolveError && (
        <div role="alert" className="flex items-center gap-1.5 text-xs text-rose-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{txResolveError}</span>
        </div>
      )}

      {targetPublicKey && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-800/70 pt-2 text-[11px] font-mono text-slate-400">
          <span className="truncate">Public key: {targetPublicKey}</span>
          <button
            type="button"
            onClick={() => { onTargetPublicKeyChange(''); onTargetTxHashChange('') }}
            disabled={disabled}
            className="text-xs text-slate-300 hover:text-slate-100 hover:underline shrink-0 cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  )
}
