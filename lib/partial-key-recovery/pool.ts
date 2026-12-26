// lib/partial-key-recovery/pool.ts — Web Worker pool orchestrator for Linear (with optional recovery_blocks), BSGS, and Kangaroo
import { createDynamicBlockTracker, type RecoveryBlockClient } from './sync/block-sync'
import { startBsgsSearch, type BsgsRunnerHandle } from './engines/bsgs/bsgs-runner'
import { selectRecoveryEngine } from './engine-selector'
import type { RecoveryEngineMode } from './history/history-types'
import { createKangarooSession, type KangarooSessionHandle } from './engines/kangaroo/kangaroo-coordinator'
import { findContiguousBlankRange } from './engines/kangaroo/kangaroo-math'
import { parseKeyTemplate } from './key-template'
import type { KeyGranularity, KeyRecoveryShard } from './recovery-types'
import { createRecoveryShards } from './sharding'
import { normalizePublicKeyInput, normalizeTargetAddressInput } from './target-normalizer'
import type { PartialKeyWorkerCommand } from './engines/linear/worker'
import { runPartialKeyRecoverySearch } from './engines/linear/worker-runner'
import type { PartialKeyBsgsProgressEvent, PartialKeyRecoveryLogSample, PartialKeyRecoveryWorkerMessage } from './worker-types'

export interface PartialKeyRecoveryPoolOptions {
  readonly template: string; readonly granularity: KeyGranularity; readonly workerCount: number
  readonly targetAddress?: string; readonly targetPublicKey?: string; readonly matchAddresses?: readonly string[]
  readonly savedOffsets?: readonly bigint[]; readonly savedShards?: readonly KeyRecoveryShard[]
  readonly wrapStartOffset?: bigint; readonly maxRepeat?: number | null
  readonly blockClient?: RecoveryBlockClient; readonly spawnWorker?: () => Worker
  readonly onProgress?: (shardIndex: number, tested: number, offset: bigint, rate: number, latestSample?: PartialKeyRecoveryLogSample, skippedCount?: number) => void
  readonly onKangarooProgress?: (totalJumps: number, ratePerSec: number, dpCount: number) => void
  readonly onBsgsProgress?: (progress: Omit<PartialKeyBsgsProgressEvent, 'type'>) => void
  readonly onMatch?: (shardIndex: number, foundKey: string, derivedAddress: string, index: bigint) => void
  readonly onFinished?: (allFound: boolean, totalTested: number) => void; readonly onError?: (message: string) => void
}

export interface PartialKeyRecoveryPoolHandle {
  readonly shards: readonly KeyRecoveryShard[]; readonly engineMode: RecoveryEngineMode
  readonly isKangaroo: boolean; readonly isBsgs: boolean
  readonly pause: () => void; readonly resume: () => void; readonly stop: () => void
  readonly getCurrentOffsets: () => bigint[]
}

const createDefaultWorker = (): Worker | null => {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null
  try { return new Worker(new URL('./engines/linear/worker.ts', import.meta.url), { type: 'module' }) } catch { return null }
}
const idlePoolHandle = (): PartialKeyRecoveryPoolHandle => ({
  shards: [], engineMode: 'linear', isKangaroo: false, isBsgs: false,
  pause: () => {}, resume: () => {}, stop: () => {}, getCurrentOffsets: () => [],
})

export const startPartialKeyRecoveryPool = (options: PartialKeyRecoveryPoolOptions): PartialKeyRecoveryPoolHandle => {
  const {
    template, granularity, workerCount, targetAddress, targetPublicKey, matchAddresses,
    savedOffsets, savedShards, wrapStartOffset, maxRepeat, blockClient, spawnWorker, onProgress, onKangarooProgress, onBsgsProgress, onMatch, onFinished, onError,
  } = options

  const parsed = parseKeyTemplate(template, granularity)
  if (!parsed.isValid) { setTimeout(() => onError?.(parsed.error ?? 'Invalid template'), 0); return idlePoolHandle() }
  const normAddrRes = normalizeTargetAddressInput(targetAddress ?? '')
  const normPubRes = normalizePublicKeyInput(targetPublicKey ?? '')
  if (!normAddrRes.isValid || !normPubRes.isValid) {
    setTimeout(() => onError?.(normAddrRes.error ?? normPubRes.error ?? 'Invalid target configuration'), 0)
    return idlePoolHandle()
  }
  const normTargetAddress = normAddrRes.kind === 'address' ? normAddrRes.normalized : undefined
  const normTargetPublicKey = normPubRes.kind === 'public-key' ? normPubRes.normalized : ''
  const contiguousRange = findContiguousBlankRange(parsed)
  const engineMode = selectRecoveryEngine(contiguousRange, normTargetPublicKey).mode
  const isKangaroo = engineMode === 'kangaroo', isBsgs = engineMode === 'bsgs'
  const shards = savedShards?.length ? [...savedShards] : createRecoveryShards(parsed.totalCombinations, isBsgs ? 1 : Math.max(1, workerCount))
  const activeOffsets: bigint[] = shards.map((sh, i) => savedOffsets?.[i] ?? sh.startIndex)
  const shardTested: number[] = shards.map(() => 0), slotTestedBase: number[] = shards.map(() => 0)
  const slotDone: boolean[] = shards.map(() => false)
  const workers: Array<Worker | null> = shards.map(() => null)
  const tracker = !isBsgs && !isKangaroo && blockClient ? createDynamicBlockTracker(blockClient) : null
  let bsgsFallback: BsgsRunnerHandle | null = null
  let isStopped = false, hasFinished = false, finishedCount = 0, anyFound = false

  const terminateAll = (): void => {
    bsgsFallback?.stop(); bsgsFallback = null
    for (const w of workers) { if (w) { try { w.postMessage({ type: 'stop' } satisfies PartialKeyWorkerCommand); w.terminate() } catch { /* ignore */ } } }
  }
  const releaseInFlight = (): void => { if (tracker) void tracker.releaseAll() }

  if (isBsgs && normTargetPublicKey) {
    const worker = spawnWorker ? spawnWorker() : createDefaultWorker()
    if (worker) {
      workers[0] = worker
      worker.onmessage = (ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => {
        const msg = ev.data; if (isStopped && msg.type !== 'match') return
        if (msg.type === 'bsgs-progress') onBsgsProgress?.({ phase: msg.phase, babyStepsBuilt: msg.babyStepsBuilt, babyStepsTotal: msg.babyStepsTotal, giantStepsDone: msg.giantStepsDone, maxGiantSteps: msg.maxGiantSteps, ratePerSec: msg.ratePerSec, elapsedMs: msg.elapsedMs, estMemoryKb: msg.estMemoryKb })
        else if (msg.type === 'match') { anyFound = true; onMatch?.(0, msg.foundKey, msg.derivedAddress, BigInt(msg.index)) }
        else if (msg.type === 'finished') { hasFinished = true; isStopped = true; terminateAll(); onFinished?.(msg.found || anyFound, msg.testedCount) }
        else if (msg.type === 'error') onError?.(msg.message)
      }
      worker.onerror = (err: ErrorEvent) => onError?.(err.message || 'BSGS worker failure')
      worker.postMessage({ type: 'start-bsgs', template, granularity, targetPublicKey: normTargetPublicKey } satisfies PartialKeyWorkerCommand)
    } else bsgsFallback = startBsgsSearch({
      targetPublicKey: normTargetPublicKey, range: contiguousRange, onProgress: (p) => onBsgsProgress?.(p), onError,
      onMatch: (sol, total) => { anyFound = true; onMatch?.(0, sol.privateKeyHex, sol.derivedAddress, sol.scalarX); shardTested[0] = total },
      onFinished: (found, total) => { hasFinished = true; isStopped = true; onFinished?.(found || anyFound, total) },
    })
    return {
      shards, engineMode: 'bsgs', isKangaroo: false, isBsgs: true,
      pause: () => { bsgsFallback?.pause(); workers.forEach((w) => w?.postMessage({ type: 'pause' } satisfies PartialKeyWorkerCommand)) },
      resume: () => { bsgsFallback?.resume(); workers.forEach((w) => w?.postMessage({ type: 'resume' } satisfies PartialKeyWorkerCommand)) },
      stop: () => { isStopped = true; terminateAll() }, getCurrentOffsets: () => [...activeOffsets],
    }
  }

  let kangarooSession: KangarooSessionHandle | null = null
  if (isKangaroo && normTargetPublicKey) {
    kangarooSession = createKangarooSession({
      targetPublicKey: normTargetPublicKey, range: contiguousRange, workerCount: Math.max(1, workerCount), onError,
      onProgress: (jumps, rate, dpCount) => onKangarooProgress?.(jumps, rate, dpCount),
      onMatch: (foundKey, derivedAddress) => { anyFound = true; onMatch?.(0, foundKey, derivedAddress, BigInt(0)) },
      onFinished: (found) => { hasFinished = true; isStopped = true; terminateAll(); onFinished?.(found, shardTested.reduce((a, b) => a + b, 0)) },
    })
  }

  const completeLinearShard = (idx: number, tested: number, found: boolean): void => {
    if (hasFinished || slotDone[idx]) return
    slotDone[idx] = true; finishedCount += 1; shardTested[idx] = tested
    if (found) anyFound = true
    if (finishedCount === shards.length || (anyFound && Boolean(normTargetAddress))) {
      hasFinished = true; isStopped = true; releaseInFlight(); terminateAll()
      onFinished?.(anyFound, shardTested.reduce((acc, n) => acc + n, 0))
    }
  }
  const dispatchLinearRange = (idx: number, shard: KeyRecoveryShard, startOff: bigint): void => {
    if (isStopped || hasFinished) return
    activeOffsets[idx] = startOff
    const worker = workers[idx] ?? (spawnWorker ? spawnWorker() : createDefaultWorker())
    if (worker) {
      workers[idx] = worker
      worker.onmessage = (ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => handleMessage(idx, ev.data)
      worker.onerror = (err: ErrorEvent) => { if (tracker) void tracker.releaseSlot(idx); onError?.(err.message || 'Recovery worker failure') }
      worker.postMessage({
        type: 'start', template, granularity, shardIndex: shard.shardIndex, totalShards: shard.totalShards,
        startIndex: shard.startIndex.toString(), endIndex: shard.endIndex.toString(), startOffset: startOff.toString(),
        ...(wrapStartOffset !== undefined && wrapStartOffset > BigInt(0) ? { wrapStartOffset: wrapStartOffset.toString() } : {}),
        ...(maxRepeat !== undefined && maxRepeat !== null ? { maxRepeat } : {}),
        ...(normTargetAddress ? { targetAddress: normTargetAddress } : {}), ...(matchAddresses?.length ? { matchAddresses } : {}),
      } satisfies PartialKeyWorkerCommand)
    } else setTimeout(() => { if (!isStopped) runPartialKeyRecoverySearch({ template, granularity, shard, startOffset: startOff, wrapStartOffset, maxRepeat, targetAddress: normTargetAddress, matchAddresses }, (m) => handleMessage(idx, m)) }, 10)
  }
  const claimAndRunSlot = async (idx: number, fallbackToLocal: boolean): Promise<void> => {
    if (!tracker || isStopped || hasFinished) return
    const res = await tracker.claimForSlot(idx)
    if (isStopped || hasFinished) { if (res.status === 'claimed') await tracker.releaseSlot(idx); return }
    if (res.status === 'claimed') {
      const b = res.block
      dispatchLinearRange(idx, { shardIndex: idx, totalShards: shards.length, startIndex: b.startIndex, endIndex: b.endIndex, totalKeys: b.endIndex - b.startIndex }, b.startIndex)
    } else if (res.status === 'unreachable' && fallbackToLocal) dispatchLinearRange(idx, shards[idx], activeOffsets[idx] ?? shards[idx].startIndex)
    else completeLinearShard(idx, shardTested[idx], false)
  }
  const handleMessage = (idx: number, msg: PartialKeyRecoveryWorkerMessage): void => {
    if (isStopped && msg.type !== 'match') return
    if (kangarooSession) { if (kangarooSession.handleWorkerMessage(idx, msg) && !hasFinished) { hasFinished = true; isStopped = true; terminateAll() } return }
    if (msg.type === 'progress') {
      const totalForSlot = slotTestedBase[idx] + msg.testedCount
      activeOffsets[idx] = BigInt(msg.currentOffset); shardTested[idx] = totalForSlot
      onProgress?.(msg.shardIndex, totalForSlot, BigInt(msg.currentOffset), msg.ratePerSec, msg.latestSample, msg.skippedCount)
    } else if (msg.type === 'match') {
      anyFound = true; activeOffsets[idx] = BigInt(msg.index)
      onMatch?.(msg.shardIndex, msg.foundKey, msg.derivedAddress, BigInt(msg.index))
      if (normTargetAddress) { if (tracker?.getActiveBlock(idx)) void tracker.markSlotDone(idx); completeLinearShard(idx, slotTestedBase[idx] + msg.testedCount, true) }
    } else if (msg.type === 'finished') {
      const totalForSlot = slotTestedBase[idx] + msg.testedCount
      activeOffsets[idx] = BigInt(msg.finalOffset); shardTested[idx] = totalForSlot
      if (tracker?.getActiveBlock(idx) && !msg.found && !isStopped && !hasFinished) { slotTestedBase[idx] = totalForSlot; void tracker.markSlotDone(idx).then(() => claimAndRunSlot(idx, false)); return }
      completeLinearShard(idx, totalForSlot, msg.found)
    } else if (msg.type === 'error') { if (tracker) void tracker.releaseSlot(idx); onError?.(msg.message) }
  }
  const kangarooCmds = kangarooSession?.getCommands() ?? []
  shards.forEach((shard, idx) => {
    if (isKangaroo) {
      const worker = spawnWorker ? spawnWorker() : createDefaultWorker()
      if (worker && kangarooCmds[idx]) {
        workers[idx] = worker; worker.onmessage = (ev: MessageEvent<PartialKeyRecoveryWorkerMessage>) => handleMessage(idx, ev.data)
        worker.onerror = (err: ErrorEvent) => onError?.(err.message || 'Recovery worker failure'); worker.postMessage(kangarooCmds[idx])
      }
      return
    }
    if (tracker) { void claimAndRunSlot(idx, true); return }
    dispatchLinearRange(idx, shard, activeOffsets[idx] ?? shard.startIndex)
  })
  return {
    shards, engineMode, isKangaroo, isBsgs: false,
    pause: () => workers.forEach((w) => w?.postMessage({ type: 'pause' } satisfies PartialKeyWorkerCommand)),
    resume: () => workers.forEach((w) => w?.postMessage({ type: 'resume' } satisfies PartialKeyWorkerCommand)),
    stop: () => { isStopped = true; kangarooSession?.stop(); releaseInFlight(); terminateAll() },
    getCurrentOffsets: () => [...activeOffsets],
  }
}
