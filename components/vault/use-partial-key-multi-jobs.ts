// components/vault/use-partial-key-multi-jobs.ts — Multi-pair hook reusing createMultiJobCoordinator, remote templates, history, and recovery_blocks
'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildRecoveryHistoryRecord, computeTemplateSignature, createMultiJobCoordinator,
  createRecoveryBlockClient, fetchRemoteRecoveryTemplate, getDefaultWorkerBudget,
  parseKeyTemplate, pushRemoteRecoveryHistory, saveRemoteRecoveryTemplate,
  type KeyGranularity, type MultiJobCheckpoint, type MultiJobDefinition,
  type MultiJobMatch, type MultiJobState, type RecoveryHistoryRecord, type ShardRangeCheckpoint,
} from '@/lib/partial-key-recovery'
import { nowVietnamIsoString } from '@/lib/time-vn'
import { useWalletStore } from '@/store/wallets'

export interface MultiPairDraft {
  readonly id: string
  readonly label: string
  readonly template: string
  readonly target: string
  readonly granularity: KeyGranularity
  readonly savedShards?: readonly ShardRangeCheckpoint[]
  readonly templateSynced: boolean | null
}

const DEFAULT_SAMPLE_TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const makePairId = (): string => `pkr-pair-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

export const usePartialKeyMultiJobs = (hardwareConcurrency?: number) => {
  const budget = getDefaultWorkerBudget(hardwareConcurrency)
  const wallets = useWalletStore((s) => s.wallets)
  const ownEvmAddresses = useMemo(() => wallets.filter((w) => w.address.startsWith('0x')).map((w) => w.address.toLowerCase()), [wallets])
  const [pairs, setPairs] = useState<MultiPairDraft[]>([
    { id: 'pkr-pair-initial-1', label: 'Pair #1', template: DEFAULT_SAMPLE_TEMPLATE, target: '', granularity: 'nibble', templateSynced: null },
  ])
  const [jobStates, setJobStates] = useState<Record<string, MultiJobState>>({})
  const [savedCheckpoints, setSavedCheckpoints] = useState<Record<string, MultiJobCheckpoint>>({})
  const [isAllRunning, setIsAllRunning] = useState<boolean>(false)
  const [notice, setNotice] = useState<string | null>(null)
  const coordinatorsRef = useRef<Map<string, ReturnType<typeof createMultiJobCoordinator>>>(new Map())
  const masterRef = useRef<ReturnType<typeof createMultiJobCoordinator> | null>(null)

  const stopAll = useCallback((): void => {
    masterRef.current?.stopAll()
    masterRef.current = null
    for (const c of coordinatorsRef.current.values()) c.stopAll()
    coordinatorsRef.current.clear()
    setIsAllRunning(false)
  }, [])

  useEffect(() => () => { stopAll() }, [stopAll])

  const persistPairMeta = useCallback(async (pair: MultiPairDraft, cp?: MultiJobCheckpoint): Promise<void> => {
    const parsed = parseKeyTemplate(pair.template, pair.granularity)
    if (!parsed.isValid) return
    const okTpl = await saveRemoteRecoveryTemplate({ runId: pair.id, rawTemplate: parsed.normalizedTemplate, granularity: pair.granularity })
    setPairs((prev) => prev.map((p) => (p.id === pair.id ? { ...p, templateSynced: okTpl } : p)))
    if (!cp) return
    const sig = computeTemplateSignature(parsed.normalizedTemplate, pair.granularity)
    const now = nowVietnamIsoString()
    const statusMap: Record<MultiJobCheckpoint['status'], RecoveryHistoryRecord['status']> = {
      queued: 'stopped', running: 'running', stopped: 'stopped', finished: 'finished', matched: 'matched', error: 'stopped',
    }
    const rec = buildRecoveryHistoryRecord({
      id: pair.id, createdAt: now, parsed, templateSignature: sig, engineMode: 'linear',
      status: statusMap[cp.status], workerCount: cp.workerCount,
      shardOffsets: cp.shards.map((s) => BigInt(s.currentOffset)),
      testedCount: cp.testedCount, elapsedMs: 0, matchCount: cp.status === 'matched' ? 1 : 0,
      targetAddress: pair.target.trim() || undefined,
    })
    await pushRemoteRecoveryHistory(rec)
  }, [])

  const toDefinition = useCallback((p: MultiPairDraft): MultiJobDefinition => {
    const trimmed = p.target.trim()
    const isPub = /^(?:0x)?(?:02|03)[0-9a-fA-F]{64}$/.test(trimmed) || /^(?:0x)?04[0-9a-fA-F]{128}$/.test(trimmed)
    return {
      id: p.id, template: p.template, granularity: p.granularity,
      ...(trimmed ? (isPub ? { targetPublicKey: trimmed } : { targetAddress: trimmed }) : ownEvmAddresses.length > 0 ? { matchAddresses: ownEvmAddresses } : {}),
      ...(p.savedShards?.length ? { savedShards: p.savedShards } : {}),
    }
  }, [ownEvmAddresses])

  const runCoordinator = useCallback((subset: readonly MultiPairDraft[], isMaster: boolean): void => {
    const byId = new Map(subset.map((p) => [p.id, p]))
    const lastSavedAt = new Map<string, number>()
    const coord = createMultiJobCoordinator({
      jobs: subset.map(toDefinition),
      hardwareConcurrency: budget + 1,
      blockClientFactory: (job, total) => createRecoveryBlockClient({ runId: job.id, totalCombinations: total }) ?? null,
      onUpdate: (states) => {
        setJobStates((prev) => {
          const next = { ...prev }
          for (const s of states) next[s.id] = s
          return next
        })
      },
      onCheckpoint: (cp) => {
        setSavedCheckpoints((prev) => ({ ...prev, [cp.jobId]: cp }))
        const pair = byId.get(cp.jobId)
        const now = Date.now()
        if (pair && (cp.status !== 'running' || now - (lastSavedAt.get(cp.jobId) ?? 0) > 10_000)) {
          lastSavedAt.set(cp.jobId, now)
          void persistPairMeta(pair, cp)
        }
      },
      onMatch: (m: MultiJobMatch) => { setNotice(`Match found on ${byId.get(m.jobId)?.label ?? m.jobId}: ${m.derivedAddress}`) },
      onAllDone: () => {
        if (isMaster) { masterRef.current = null; setIsAllRunning(false) }
        else { for (const p of subset) coordinatorsRef.current.delete(p.id) }
      },
    })
    if (isMaster) { stopAll(); masterRef.current = coord; setIsAllRunning(true) }
    else { for (const p of subset) { coordinatorsRef.current.get(p.id)?.stopAll(); coordinatorsRef.current.set(p.id, coord) } }
    for (const p of subset) void persistPairMeta(p)
    coord.start()
  }, [budget, persistPairMeta, stopAll, toDefinition])

  const addPair = (): void => {
    setPairs((prev) => [
      ...prev,
      { id: makePairId(), label: `Pair #${prev.length + 1}`, template: DEFAULT_SAMPLE_TEMPLATE, target: '', granularity: 'nibble', templateSynced: null },
    ])
  }
  const updatePair = (id: string, patch: Partial<Pick<MultiPairDraft, 'template' | 'target' | 'granularity' | 'label'>>): void => {
    setPairs((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch, savedShards: undefined } : p)))
  }
  const removePair = (id: string): void => {
    masterRef.current?.stopJob(id)
    coordinatorsRef.current.get(id)?.stopJob(id)
    coordinatorsRef.current.delete(id)
    setPairs((prev) => prev.filter((p) => p.id !== id))
  }
  const startPair = (id: string): void => {
    const pair = pairs.find((p) => p.id === id)
    if (pair) runCoordinator([pair], false)
  }
  const stopPair = (id: string): void => {
    masterRef.current?.stopJob(id)
    coordinatorsRef.current.get(id)?.stopJob(id)
    coordinatorsRef.current.delete(id)
  }
  const startAll = (): void => { if (pairs.length > 0) runCoordinator(pairs, true) }
  const resumePair = async (id: string): Promise<void> => {
    const pair = pairs.find((p) => p.id === id)
    if (!pair) return
    const remoteTpl = await fetchRemoteRecoveryTemplate(id)
    const shards = savedCheckpoints[id]?.shards ?? pair.savedShards
    const updated: MultiPairDraft = {
      ...pair,
      template: remoteTpl?.rawTemplate ?? pair.template,
      granularity: remoteTpl?.granularity ?? pair.granularity,
      ...(shards?.length ? { savedShards: shards } : {}),
    }
    setPairs((prev) => prev.map((p) => (p.id === id ? updated : p)))
    runCoordinator([updated], false)
  }

  return {
    budget, ownWalletCount: ownEvmAddresses.length, pairs, jobStates, savedCheckpoints, isAllRunning, notice,
    addPair, updatePair, removePair, startPair, stopPair, startAll, stopAll, resumePair,
  }
}
