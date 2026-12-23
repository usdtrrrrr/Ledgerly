// components/vault/use-tx-public-key-resolver.ts — React hook for resolving Ethereum transaction hashes to public keys via shared normalizer
'use client'

import { useCallback, useState } from 'react'
import { normalizeTxHashInput, resolvePublicKeyFromTxHash } from '@/lib/partial-key-recovery'

export interface TxPublicKeyResolverState {
  readonly targetPublicKey: string
  readonly setTargetPublicKey: (key: string) => void
  readonly targetTxHash: string
  readonly setTargetTxHash: (tx: string) => void
  readonly isResolvingTx: boolean
  readonly txResolveError: string | null
  readonly resolveTxHash: (txHash?: string) => Promise<boolean>
  readonly clearPublicKey: () => void
}

export const useTxPublicKeyResolver = (): TxPublicKeyResolverState => {
  const [targetPublicKey, setTargetPublicKey] = useState<string>('')
  const [targetTxHash, setTargetTxHash] = useState<string>('')
  const [isResolvingTx, setIsResolvingTx] = useState<boolean>(false)
  const [txResolveError, setTxResolveError] = useState<string | null>(null)

  const resolveTxHash = useCallback(async (customTx?: string): Promise<boolean> => {
    const check = normalizeTxHashInput(customTx ?? targetTxHash)
    if (check.kind === 'empty') {
      setTxResolveError('Please provide an Ethereum transaction hash (64 hex chars, with or without 0x)')
      return false
    }
    if (!check.isValid) {
      setTxResolveError(check.error ?? 'Invalid transaction hash')
      return false
    }
    setIsResolvingTx(true)
    setTxResolveError(null)
    try {
      const res = await resolvePublicKeyFromTxHash(check.normalized)
      if (res.uncompressedHex) {
        setTargetTxHash(check.normalized)
        setTargetPublicKey(res.uncompressedHex)
        setIsResolvingTx(false)
        return true
      }
      setTxResolveError('Failed to recover public key from transaction')
      setIsResolvingTx(false)
      return false
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setTxResolveError(msg)
      setIsResolvingTx(false)
      return false
    }
  }, [targetTxHash])

  const clearPublicKey = useCallback((): void => {
    setTargetPublicKey('')
    setTargetTxHash('')
    setTxResolveError(null)
  }, [])

  return {
    targetPublicKey,
    setTargetPublicKey,
    targetTxHash,
    setTargetTxHash,
    isResolvingTx,
    txResolveError,
    resolveTxHash,
    clearPublicKey,
  }
}
