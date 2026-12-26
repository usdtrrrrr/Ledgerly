// components/vault/use-partial-key-multi-jobs.ts — Multi-pair hook connected to the unified partial-key coordinator store
'use client'

import { useEffect, useMemo, useState } from 'react'
import { getDefaultWorkerBudget } from '@/lib/partial-key-recovery'
import { getVanitySessionWorkerCap } from '@/lib/vanity-perf-mode'
import { usePartialKeyCoordinatorStore, type MultiPairDraft } from '@/store/partial-key-coordinator'
import { useWalletStore } from '@/store/wallets'

export type { MultiPairDraft }

export const usePartialKeyMultiJobs = (hardwareConcurrency?: number) => {
  const pairs = usePartialKeyCoordinatorStore((s) => s.pairs)
  const jobStates = usePartialKeyCoordinatorStore((s) => s.jobStates)
  const savedCheckpoints = usePartialKeyCoordinatorStore((s) => s.savedCheckpoints)
  const isAllRunning = usePartialKeyCoordinatorStore((s) => s.isAllRunning)
  const notice = usePartialKeyCoordinatorStore((s) => s.notice)
  const storeBudget = usePartialKeyCoordinatorStore((s) => s.budget)

  const [sessionCap, setSessionCap] = useState<number>(() =>
    hardwareConcurrency !== undefined
      ? getDefaultWorkerBudget(hardwareConcurrency)
      : (typeof window !== 'undefined' ? getVanitySessionWorkerCap().cap : storeBudget),
  )

  useEffect(() => {
    if (hardwareConcurrency !== undefined) {
      const b = getDefaultWorkerBudget(hardwareConcurrency)
      setSessionCap(b)
      if (usePartialKeyCoordinatorStore.getState().budget !== b) {
        usePartialKeyCoordinatorStore.getState().setBudget(b)
      }
      return
    }
    const sync = (): void => {
      const b = getVanitySessionWorkerCap().cap
      setSessionCap(b)
      if (usePartialKeyCoordinatorStore.getState().budget !== b) {
        usePartialKeyCoordinatorStore.getState().setBudget(b)
      }
    }
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [hardwareConcurrency])

  const budget = sessionCap

  const wallets = useWalletStore((s) => s.wallets)
  const ownEvmAddresses = useMemo(
    () => wallets.filter((w) => w.address.startsWith('0x')).map((w) => w.address.toLowerCase()),
    [wallets],
  )

  return {
    budget,
    ownWalletCount: ownEvmAddresses.length,
    pairs,
    jobStates,
    savedCheckpoints,
    isAllRunning,
    notice,
    addPair: usePartialKeyCoordinatorStore.getState().addPair,
    updatePair: usePartialKeyCoordinatorStore.getState().updatePair,
    removePair: usePartialKeyCoordinatorStore.getState().removePair,
    startPair: (id: string) => usePartialKeyCoordinatorStore.getState().startPair(id, hardwareConcurrency),
    stopPair: usePartialKeyCoordinatorStore.getState().stopPair,
    startAll: () => usePartialKeyCoordinatorStore.getState().startAll(hardwareConcurrency),
    stopAll: usePartialKeyCoordinatorStore.getState().stopAll,
    resumePair: (id: string) => usePartialKeyCoordinatorStore.getState().resumePairSaved(id, hardwareConcurrency),
  }
}
