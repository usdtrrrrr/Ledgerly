// store/partial-key-coordinator.ts — Single shared multi-job coordinator store for single-run (Pair #1) and Multi-Pair Queue
import { create } from 'zustand'
import {
  buildRecoveryHistoryRecord, computeTemplateSignature, createMultiJobCoordinator,
  createRecoveryBlockClient, fetchRemoteRecoveryTemplate, getDefaultWorkerBudget,
  loadRecoveryHistory, mergeRecoveryHistory, parseKeyTemplate, pushRemoteRecoveryHistory,
  saveRecoveryHistory,
  type KeyGranularity, type KeyRecoveryShard, type MultiJobCheckpoint, type MultiJobDefinition,
  type MultiJobMatch, type MultiJobState, type PkrMaxRepeat, type RecoveryEngineMode,
  type RecoveryHistoryRecord, type ShardRangeCheckpoint,
} from '@/lib/partial-key-recovery'
import { nowVietnamIsoString } from '@/lib/time-vn'
import { getVanitySessionWorkerCap } from '@/lib/vanity-perf-mode'
import { useWalletStore } from '@/store/wallets'

export const SINGLE_RUN_PAIR_ID = 'pkr-pair-initial-1'

export interface MultiPairDraft {
  readonly id: string; readonly label: string; readonly template: string; readonly target: string
  readonly granularity: KeyGranularity; readonly workerCount: number
  readonly wrapStartOffset?: string; readonly maxRepeat?: PkrMaxRepeat | null
  readonly savedShards?: readonly ShardRangeCheckpoint[]; readonly templateSynced: boolean | null
}

export type PairPatch = Partial<Pick<MultiPairDraft, 'template' | 'target' | 'granularity' | 'label' | 'workerCount' | 'wrapStartOffset' | 'maxRepeat' | 'savedShards'>>

export interface Pair1LiveHandlers {
  readonly onJobStart?: (shards: readonly KeyRecoveryShard[], engineMode: RecoveryEngineMode, offsets: readonly bigint[]) => void
  readonly onProgress?: (si: number, tested: number, offset: bigint, rate: number, sample?: { readonly address: string; readonly offset: string; readonly timeMs: number; readonly fillIn?: string }) => void
  readonly onBsgsProgress?: (progress: { readonly phase: 'baby' | 'giant'; readonly babyStepsBuilt: number; readonly babyStepsTotal: number; readonly giantStepsDone: number; readonly maxGiantSteps: number; readonly ratePerSec: number; readonly elapsedMs: number; readonly estMemoryKb: number }) => void
  readonly onKangarooProgress?: (jumps: number, rate: number, dpCount: number) => void
  readonly onMatch?: (match: MultiJobMatch) => void
  readonly onJobDone?: (state: MultiJobState) => void
}

const DEFAULT_SAMPLE_TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
const clampWc = (n: number, max: number): number => Math.max(1, Math.min(max, Math.floor(Number.isFinite(n) ? n : max)))
const renumber = (list: readonly MultiPairDraft[]): MultiPairDraft[] => list.map((p, idx) => ({ ...p, label: `Pair #${idx + 1}` }))
const STATUS_MAP: Record<MultiJobCheckpoint['status'], RecoveryHistoryRecord['status']> = {
  queued: 'stopped', running: 'running', paused: 'paused', stopped: 'stopped', finished: 'finished', matched: 'matched', error: 'stopped',
}

export interface PartialKeyCoordinatorStoreState {
  pairs: MultiPairDraft[]; jobStates: Record<string, MultiJobState>; savedCheckpoints: Record<string, MultiJobCheckpoint>
  sharedHistory: RecoveryHistoryRecord[]; isAllRunning: boolean; notice: string | null
  activeWorkers: number; budget: number
  setBudget: (b: number) => void; addPair: () => void; removePair: (id: string) => void
  updatePair: (id: string, patch: PairPatch) => void; syncPair1: (patch: PairPatch) => void
  registerPair1Handlers: (handlers: Pair1LiveHandlers | null) => void
  registerHistoryListener: (listener: ((rec: RecoveryHistoryRecord) => void) | null) => void
  startPair: (id: string, hc?: number, spawnWorker?: () => Worker, overrideDef?: Partial<MultiJobDefinition>) => void
  stopPair: (id: string) => void; pausePair: (id: string) => void; resumePair: (id: string) => void
  startAll: (hc?: number, spawnWorker?: () => Worker) => void; stopAll: () => void
  resumePairSaved: (id: string, hc?: number) => Promise<void>
  resetForTests: () => void
}

let activeCoordinator: ReturnType<typeof createMultiJobCoordinator> | null = null
let activeSpawnWorker: (() => Worker) | undefined, pair1Handlers: Pair1LiveHandlers | null = null
let historyListener: ((rec: RecoveryHistoryRecord) => void) | null = null, pair1WorkerCountCustom = false
const mkPair1 = (wc: number): MultiPairDraft => ({ id: SINGLE_RUN_PAIR_ID, label: 'Pair #1', template: DEFAULT_SAMPLE_TEMPLATE, target: '', granularity: 'nibble', workerCount: wc, wrapStartOffset: '0', maxRepeat: null, templateSynced: null })

const toDef = (p: MultiPairDraft, budget: number, ownAddrs: readonly string[]): MultiJobDefinition => {
  const trimmed = p.target.trim()
  const isPub = /^(?:0x)?(?:02|03)[0-9a-fA-F]{64}$/.test(trimmed) || /^(?:0x)?04[0-9a-fA-F]{128}$/.test(trimmed)
  return {
    id: p.id, template: p.template, granularity: p.granularity, workerCount: clampWc(p.workerCount, budget),
    ...(trimmed ? (isPub ? { targetPublicKey: trimmed } : { targetAddress: trimmed }) : ownAddrs.length > 0 ? { matchAddresses: ownAddrs } : {}),
    ...(p.savedShards?.length ? { savedShards: p.savedShards } : {}),
    ...(p.wrapStartOffset && p.wrapStartOffset !== '0' ? { wrapStartOffset: p.wrapStartOffset } : {}),
    ...(p.maxRepeat ? { maxRepeat: p.maxRepeat } : {}),
  }
}

export const usePartialKeyCoordinatorStore = create<PartialKeyCoordinatorStoreState>()((set, get) => {
  const persistCheckpoint = (cp: MultiJobCheckpoint): void => {
    set((prev) => ({ savedCheckpoints: { ...prev.savedCheckpoints, [cp.jobId]: cp } }))
    const targetPair = get().pairs.find((p) => p.id === cp.jobId)
    if (!targetPair) return
    const parsed = parseKeyTemplate(targetPair.template, targetPair.granularity)
    if (!parsed.isValid) return
    const rec = buildRecoveryHistoryRecord({
      id: targetPair.id, createdAt: nowVietnamIsoString(), parsed,
      templateSignature: computeTemplateSignature(parsed.normalizedTemplate, targetPair.granularity),
      engineMode: get().jobStates[cp.jobId]?.engineMode ?? 'linear', status: STATUS_MAP[cp.status],
      workerCount: cp.workerCount, shardOffsets: cp.shards.map((x) => BigInt(x.currentOffset)),
      testedCount: cp.testedCount, elapsedMs: 0, matchCount: cp.status === 'matched' ? 1 : 0,
      targetAddress: targetPair.target.trim() || undefined,
      wrapStartOffset: cp.wrapStartOffset ?? targetPair.wrapStartOffset, maxRepeat: targetPair.maxRepeat ?? null,
    })
    const merged = mergeRecoveryHistory([rec], get().sharedHistory.length > 0 ? get().sharedHistory : loadRecoveryHistory())
    set({ sharedHistory: merged })
    saveRecoveryHistory(merged)
    historyListener?.(rec)
    void pushRemoteRecoveryHistory(rec)
  }

  const ensureCoordinator = (hc?: number, spawnWorker?: () => Worker): ReturnType<typeof createMultiJobCoordinator> => {
    if (spawnWorker) activeSpawnWorker = spawnWorker
    const targetBudget = hc !== undefined ? getDefaultWorkerBudget(hc) : get().budget
    if (activeCoordinator) {
      if (activeCoordinator.budget !== targetBudget) activeCoordinator.updateBudget(targetBudget)
      return activeCoordinator
    }
    set({ budget: targetBudget })
    activeCoordinator = createMultiJobCoordinator({
      jobs: [], hardwareConcurrency: hc ?? targetBudget + 1, spawnWorker: activeSpawnWorker,
      blockClientFactory: (job, total) => createRecoveryBlockClient({ runId: job.id, totalCombinations: total }) ?? null,
      onUpdate: (states) => {
        const map: Record<string, MultiJobState> = {}
        let act = 0, runningOrQueued = false
        for (const st of states) {
          map[st.id] = st
          if (st.status === 'running') { act += st.workerCount; runningOrQueued = true }
          else if (st.status === 'queued') runningOrQueued = true
        }
        set({ jobStates: map, activeWorkers: act, isAllRunning: runningOrQueued })
      },
      onJobStart: (jid, shards, engineMode, offsets) => { if (jid === SINGLE_RUN_PAIR_ID) pair1Handlers?.onJobStart?.(shards, engineMode, offsets) },
      onCheckpoint: persistCheckpoint,
      onMatch: (m: MultiJobMatch) => {
        const label = get().pairs.find((p) => p.id === m.jobId)?.label ?? m.jobId
        set({ notice: `Match found on ${label}: ${m.derivedAddress}` })
        if (m.jobId === SINGLE_RUN_PAIR_ID) pair1Handlers?.onMatch?.(m)
      },
      onProgress: (jid, si, tested, off, rate, sample) => { if (jid === SINGLE_RUN_PAIR_ID) pair1Handlers?.onProgress?.(si, tested, off, rate, sample) },
      onBsgsProgress: (jid, p) => { if (jid === SINGLE_RUN_PAIR_ID) pair1Handlers?.onBsgsProgress?.(p) },
      onKangarooProgress: (jid, j, r, d) => { if (jid === SINGLE_RUN_PAIR_ID) pair1Handlers?.onKangarooProgress?.(j, r, d) },
      onJobDone: (st) => { if (st.id === SINGLE_RUN_PAIR_ID) pair1Handlers?.onJobDone?.(st) },
      onAllDone: () => { set({ isAllRunning: false, activeWorkers: 0 }) },
    })
    return activeCoordinator
  }

  return {
    pairs: [mkPair1(getVanitySessionWorkerCap().cap)],
    jobStates: {}, savedCheckpoints: {}, sharedHistory: [], isAllRunning: false, notice: null, activeWorkers: 0,
    budget: getVanitySessionWorkerCap().cap,
    setBudget: (budget: number) => {
      set((s) => ({ budget, pairs: s.pairs.map((p) => (p.id === SINGLE_RUN_PAIR_ID ? { ...p, workerCount: pair1WorkerCountCustom ? clampWc(p.workerCount, budget) : budget } : p)) }))
      activeCoordinator?.updateBudget(budget)
    },
    addPair: () => set((s) => ({ pairs: renumber([...s.pairs, { id: `pkr-pair-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, label: '', template: DEFAULT_SAMPLE_TEMPLATE, target: '', granularity: 'nibble', workerCount: s.budget, wrapStartOffset: '0', maxRepeat: null, templateSynced: null }]) })),
    removePair: (id: string) => {
      if (id === SINGLE_RUN_PAIR_ID) return
      activeCoordinator?.stopJob(id)
      set((s) => ({ pairs: renumber(s.pairs.filter((p) => p.id !== id)) }))
    },
    updatePair: (id: string, patch: PairPatch) => {
      if (id === SINGLE_RUN_PAIR_ID && patch.workerCount !== undefined) pair1WorkerCountCustom = true
      const resets = 'template' in patch || 'target' in patch || 'granularity' in patch || 'wrapStartOffset' in patch
      set((s) => ({ pairs: s.pairs.map((p) => (p.id === id ? { ...p, ...patch, ...(patch.workerCount !== undefined ? { workerCount: clampWc(patch.workerCount, s.budget) } : {}), ...(resets && !('savedShards' in patch) ? { savedShards: undefined } : {}) } : p)) }))
    },
    syncPair1: (patch: PairPatch) => {
      if (patch.workerCount !== undefined) pair1WorkerCountCustom = true
      set((s) => ({ pairs: s.pairs.map((p) => (p.id === SINGLE_RUN_PAIR_ID ? { ...p, ...patch, ...(patch.workerCount !== undefined ? { workerCount: clampWc(patch.workerCount, s.budget) } : {}) } : p)) }))
    },
    registerPair1Handlers: (handlers) => { pair1Handlers = handlers },
    registerHistoryListener: (listener) => { historyListener = listener },
    startPair: (id, hc, spawnWorker, overrideDef) => {
      const s = get(), pair = s.pairs.find((p) => p.id === id)
      if (!pair) return
      const ownAddrs = useWalletStore.getState().wallets.filter((w) => w.address.startsWith('0x')).map((w) => w.address.toLowerCase())
      const coord = ensureCoordinator(hc, spawnWorker)
      coord.enqueueJob({ ...toDef(pair, coord.budget, ownAddrs), ...overrideDef, id: pair.id })
    },
    stopPair: (id) => {
      activeCoordinator?.stopJob(id)
      set((s) => ({ activeWorkers: activeCoordinator?.getUsedWorkers() ?? 0, jobStates: { ...s.jobStates, [id]: { ...(s.jobStates[id] ?? { id, status: 'stopped', engineMode: 'linear', workerCount: 0, testedCount: 0, totalCombinations: '0', offsets: [], match: null, error: null }), status: 'stopped' } } }))
    },
    pausePair: (id) => { activeCoordinator?.pauseJob(id) },
    resumePair: (id) => { activeCoordinator?.resumeJob(id) },
    startAll: (hc, spawnWorker) => {
      const s = get(), ownAddrs = useWalletStore.getState().wallets.filter((w) => w.address.startsWith('0x')).map((w) => w.address.toLowerCase())
      const coord = ensureCoordinator(hc, spawnWorker)
      for (const p of s.pairs) coord.enqueueJob(toDef(p, coord.budget, ownAddrs))
    },
    stopAll: () => {
      activeCoordinator?.stopAll()
      set({ isAllRunning: false, activeWorkers: 0 })
    },
    resumePairSaved: async (id, hc) => {
      const pair = get().pairs.find((p) => p.id === id)
      if (!pair) return
      const remoteTpl = await fetchRemoteRecoveryTemplate(id)
      const cp = get().savedCheckpoints[id]
      get().updatePair(id, {
        template: remoteTpl?.rawTemplate ?? pair.template, granularity: remoteTpl?.granularity ?? pair.granularity,
        savedShards: cp?.shards ?? pair.savedShards, wrapStartOffset: cp?.wrapStartOffset ?? pair.wrapStartOffset,
      })
      get().startPair(id, hc)
    },
    resetForTests: () => {
      activeCoordinator?.stopAll(); activeCoordinator = null; activeSpawnWorker = undefined; pair1Handlers = null; historyListener = null; pair1WorkerCountCustom = false
      const cap = getVanitySessionWorkerCap().cap
      set({ pairs: [mkPair1(cap)], jobStates: {}, savedCheckpoints: {}, sharedHistory: [], isAllRunning: false, notice: null, activeWorkers: 0, budget: cap })
    },
  }
})
