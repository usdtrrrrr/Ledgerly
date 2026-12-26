// lib/partial-key-recovery/multi-job/multi-job-coordinator.ts — Shared multi-job recovery coordinator with dynamic enqueueJob, budget enforcement, FIFO queuing, and live callbacks
import { parseKeyTemplate } from '../key-template'
import {
  createCheckpointPayload, createInitialJobState, getDefaultWorkerBudget, resolveJobShards,
  type MultiJobCheckpoint, type MultiJobCoordinatorOptions, type MultiJobDefinition,
  type MultiJobMatch, type MultiJobState, type MultiJobStatus,
} from './multi-job-types'
import { startPartialKeyRecoveryPool, type PartialKeyRecoveryPoolHandle } from '../pool'
import type { KeyRecoveryShard } from '../recovery-types'
import { normalizeStartOffset } from '../sharding'
import { normalizePublicKeyInput, normalizeTargetAddressInput } from '../target-normalizer'

export {
  getDefaultWorkerBudget, type MultiJobCheckpoint, type MultiJobCoordinatorOptions,
  type MultiJobDefinition, type MultiJobMatch, type MultiJobState, type MultiJobStatus,
}

export const createMultiJobCoordinator = (options: MultiJobCoordinatorOptions) => {
  let budget = getDefaultWorkerBudget(options.hardwareConcurrency)
  const knownJobs = new Map<string, MultiJobDefinition>()
  const jobOrder: string[] = []
  const queue: MultiJobDefinition[] = []
  const handles = new Map<string, PartialKeyRecoveryPoolHandle>()
  const states = new Map<string, MultiJobState>()
  const shardMaps = new Map<string, KeyRecoveryShard[]>()
  const wrapShifts = new Map<string, bigint>()
  let usedWorkers = 0
  let disposed = false

  const registerJob = (job: MultiJobDefinition, pushToQueue: boolean): void => {
    const parsed = parseKeyTemplate(job.template, job.granularity)
    if (!knownJobs.has(job.id)) jobOrder.push(job.id)
    knownJobs.set(job.id, job)
    states.set(job.id, createInitialJobState(job, parsed.isValid ? parsed.totalCombinations.toString() : '0'))
    if (pushToQueue && !handles.has(job.id) && !queue.some((q) => q.id === job.id)) queue.push(job)
  }
  for (const job of options.jobs) registerJob(job, true)

  const snapshot = (): MultiJobState[] =>
    jobOrder.map((id) => states.get(id)).filter((s): s is MultiJobState => Boolean(s))
  const emitUpdate = (): void => { options.onUpdate?.(snapshot()) }
  const setState = (id: string, patch: Partial<MultiJobState>): MultiJobState => {
    const prev = states.get(id) ?? createInitialJobState({ id, template: '', granularity: 'nibble' }, '0')
    const next: MultiJobState = { ...prev, ...patch }
    states.set(id, next)
    return next
  }
  const emitCheckpoint = (id: string, offsets: readonly bigint[], testedCount: number, status: MultiJobStatus): void => {
    const shards = shardMaps.get(id) ?? []
    const shift = wrapShifts.get(id) ?? BigInt(0)
    options.onCheckpoint?.(createCheckpointPayload(id, shards, offsets, testedCount, status, shift > BigInt(0) ? shift.toString() : undefined))
  }
  const maybeFinishAll = (): void => {
    if (queue.length === 0 && handles.size === 0) options.onAllDone?.(snapshot())
  }

  const startJob = (job: MultiJobDefinition, allocWorkers: number): boolean => {
    const parsed = parseKeyTemplate(job.template, job.granularity)
    const addrRes = normalizeTargetAddressInput(job.targetAddress ?? '')
    const pubRes = normalizePublicKeyInput(job.targetPublicKey ?? '')
    const hasTarget = Boolean(addrRes.normalized || pubRes.normalized)
    if (!parsed.isValid || !addrRes.isValid || !pubRes.isValid) {
      const st = setState(job.id, { status: 'error', error: parsed.error ?? addrRes.error ?? pubRes.error ?? 'Invalid job configuration' })
      options.onJobDone?.(st)
      return false
    }
    const { shards, offsets } = resolveJobShards(job, parsed.totalCombinations, allocWorkers)
    const effectiveWorkers = Math.max(1, shards.length)
    const wrapStartOffset = normalizeStartOffset(job.wrapStartOffset, parsed.totalCombinations)
    shardMaps.set(job.id, shards)
    wrapShifts.set(job.id, wrapStartOffset)
    usedWorkers += effectiveWorkers
    const perShardTested = shards.map(() => 0)
    const blockClient = options.blockClientFactory?.(job, parsed.totalCombinations) ?? undefined

    const handle = startPartialKeyRecoveryPool({
      template: parsed.normalizedTemplate,
      granularity: job.granularity,
      workerCount: effectiveWorkers,
      targetAddress: addrRes.normalized || undefined,
      targetPublicKey: pubRes.normalized || undefined,
      matchAddresses: hasTarget ? undefined : job.matchAddresses,
      savedOffsets: offsets,
      savedShards: job.savedShards?.length ? shards : undefined,
      wrapStartOffset,
      maxRepeat: job.maxRepeat ?? null,
      blockClient,
      spawnWorker: options.spawnWorker,
      onProgress: (si, sTested, off, rate, sample, skipped) => {
        perShardTested[si] = sTested
        const sumTested = perShardTested.reduce((a, b) => a + b, 0)
        const curOffsets = handle.getCurrentOffsets()
        curOffsets[si] = off
        setState(job.id, { testedCount: sumTested, offsets: curOffsets.map((x) => x.toString()) })
        emitCheckpoint(job.id, curOffsets, sumTested, 'running')
        options.onProgress?.(job.id, si, sTested, off, rate, sample, skipped)
        emitUpdate()
      },
      onBsgsProgress: (p) => { options.onBsgsProgress?.(job.id, p) },
      onKangarooProgress: (jumps, rate, dp) => { options.onKangarooProgress?.(job.id, jumps, rate, dp) },
      onMatch: (si, foundKey, derivedAddress, idx) => {
        if (addrRes.normalized && derivedAddress.toLowerCase() !== addrRes.normalized.toLowerCase()) return
        const match: MultiJobMatch = { jobId: job.id, shardIndex: si, foundKey, derivedAddress, index: idx.toString() }
        setState(job.id, { match, status: 'matched' })
        options.onMatch?.(match)
        emitUpdate()
      },
      onFinished: (found, totalTested) => {
        handles.delete(job.id)
        usedWorkers = Math.max(0, usedWorkers - effectiveWorkers)
        const finalStatus: MultiJobStatus = found || states.get(job.id)?.match ? 'matched' : 'finished'
        const curOffsets = handle.getCurrentOffsets()
        const st = setState(job.id, { status: finalStatus, testedCount: totalTested, offsets: curOffsets.map((x) => x.toString()) })
        emitCheckpoint(job.id, curOffsets, totalTested, finalStatus)
        options.onJobDone?.(st)
        pump()
      },
      onError: (msg) => {
        handles.delete(job.id)
        usedWorkers = Math.max(0, usedWorkers - effectiveWorkers)
        const st = setState(job.id, { status: 'error', error: msg })
        options.onJobDone?.(st)
        pump()
      },
    })
    handles.set(job.id, handle)
    setState(job.id, { status: 'running', engineMode: handle.engineMode, workerCount: effectiveWorkers, offsets: offsets.map((x) => x.toString()) })
    options.onJobStart?.(job.id, shards, handle.engineMode, offsets)
    return true
  }

  const pump = (): void => {
    if (disposed) return
    while (queue.length > 0 && usedWorkers < budget) {
      const nextJob = queue[0]
      const free = budget - usedWorkers
      const fixedWc = nextJob.savedShards?.length ?? 0
      const requestedWc = nextJob.workerCount !== undefined ? Math.max(1, Math.min(budget, Math.floor(nextJob.workerCount))) : 0
      const targetWc = fixedWc > 0 ? Math.min(budget, fixedWc) : requestedWc
      if (targetWc > 0 && handles.size > 0 && free < targetWc) break
      const alloc = targetWc > 0 ? Math.min(free, targetWc) : Math.max(1, Math.floor(free / Math.max(1, queue.length)))
      queue.shift()
      startJob(nextJob, Math.max(1, fixedWc > 0 ? fixedWc : alloc))
    }
    emitUpdate()
    maybeFinishAll()
  }

  const pauseJob = (jobId: string): void => {
    const h = handles.get(jobId)
    if (!h) return
    h.pause(); setState(jobId, { status: 'paused' })
    emitCheckpoint(jobId, h.getCurrentOffsets(), states.get(jobId)?.testedCount ?? 0, 'paused')
    emitUpdate()
  }
  const resumeJob = (jobId: string): void => {
    const h = handles.get(jobId)
    if (!h) return
    h.resume(); setState(jobId, { status: 'running' }); emitUpdate()
  }
  const stopJob = (jobId: string): void => {
    const qIdx = queue.findIndex((j) => j.id === jobId)
    if (qIdx >= 0) {
      queue.splice(qIdx, 1)
      const st = setState(jobId, { status: 'stopped' })
      options.onJobDone?.(st); emitUpdate(); maybeFinishAll(); return
    }
    const h = handles.get(jobId)
    if (!h) return
    const curOffsets = h.getCurrentOffsets()
    h.stop(); handles.delete(jobId)
    usedWorkers = Math.max(0, usedWorkers - (shardMaps.get(jobId)?.length ?? 1))
    const st = setState(jobId, { status: 'stopped', offsets: curOffsets.map((x) => x.toString()) })
    emitCheckpoint(jobId, curOffsets, st.testedCount, 'stopped')
    options.onJobDone?.(st); pump()
  }

  return {
    get budget(): number { return budget },
    updateBudget: (nextBudget: number): void => {
      budget = Math.max(1, Math.floor(Number.isFinite(nextBudget) ? nextBudget : budget)); pump()
    },
    enqueueJob: (job: MultiJobDefinition): void => {
      disposed = false
      if (handles.has(job.id)) return
      const existingIdx = queue.findIndex((j) => j.id === job.id)
      if (existingIdx >= 0) queue.splice(existingIdx, 1)
      registerJob(job, true); pump()
    },
    start: pump, stopJob, pauseJob, resumeJob,
    stopAll: (): void => { disposed = true; for (const id of [...jobOrder]) stopJob(id) },
    getStates: snapshot, getUsedWorkers: (): number => usedWorkers,
    getJobHandle: (jobId: string) => handles.get(jobId),
    getJobShards: (jobId: string): readonly KeyRecoveryShard[] => shardMaps.get(jobId) ?? [],
  }
}
