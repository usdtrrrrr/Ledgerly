// lib/partial-key-recovery/multi-job-coordinator.ts — Multi-job recovery coordinator sharing hardwareConcurrency-1 workers with FIFO queuing
import { parseKeyTemplate } from '../key-template'
import {
  buildShardCheckpoints,
  clampWorkerCount,
  getDefaultWorkerBudget,
  resolveJobShards,
  type MultiJobCheckpoint,
  type MultiJobCoordinatorOptions,
  type MultiJobDefinition,
  type MultiJobMatch,
  type MultiJobState,
  type MultiJobStatus,
} from './multi-job-types'
import { startPartialKeyRecoveryPool, type PartialKeyRecoveryPoolHandle } from '../pool'
import type { KeyRecoveryShard } from '../recovery-types'
import { normalizePublicKeyInput, normalizeTargetAddressInput } from '../target-normalizer'

export {
  getDefaultWorkerBudget,
  type MultiJobCheckpoint,
  type MultiJobCoordinatorOptions,
  type MultiJobDefinition,
  type MultiJobMatch,
  type MultiJobState,
  type MultiJobStatus,
}

export const createMultiJobCoordinator = (options: MultiJobCoordinatorOptions) => {
  const budget = getDefaultWorkerBudget(options.hardwareConcurrency)
  const queue: MultiJobDefinition[] = [...options.jobs]
  const handles = new Map<string, PartialKeyRecoveryPoolHandle>()
  const states = new Map<string, MultiJobState>()
  const shardMaps = new Map<string, KeyRecoveryShard[]>()
  let usedWorkers = 0
  let disposed = false

  for (const job of options.jobs) {
    const parsed = parseKeyTemplate(job.template, job.granularity)
    states.set(job.id, {
      id: job.id,
      status: 'queued',
      engineMode: 'linear',
      workerCount: job.savedShards?.length ? job.savedShards.length : 0,
      testedCount: 0,
      totalCombinations: parsed.isValid ? parsed.totalCombinations.toString() : '0',
      offsets: [],
      match: null,
      error: null,
    })
  }

  const snapshot = (): MultiJobState[] =>
    options.jobs.map((j) => states.get(j.id)).filter((s): s is MultiJobState => Boolean(s))
  const emitUpdate = (): void => { options.onUpdate?.(snapshot()) }
  const setState = (id: string, patch: Partial<MultiJobState>): MultiJobState => {
    const prev = states.get(id)!
    const next: MultiJobState = { ...prev, ...patch }
    states.set(id, next)
    return next
  }
  const emitCheckpoint = (id: string, offsets: readonly bigint[], testedCount: number, status: MultiJobStatus): void => {
    const shards = shardMaps.get(id) ?? []
    options.onCheckpoint?.({
      jobId: id,
      workerCount: shards.length || 1,
      shards: buildShardCheckpoints(shards, offsets),
      testedCount,
      status,
    })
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
      const st = setState(job.id, {
        status: 'error',
        error: parsed.error ?? addrRes.error ?? pubRes.error ?? 'Invalid job configuration',
      })
      options.onJobDone?.(st)
      return false
    }
    const { shards, offsets } = resolveJobShards(job, parsed.totalCombinations, allocWorkers)
    const effectiveWorkers = Math.max(1, shards.length)
    shardMaps.set(job.id, shards)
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
      blockClient,
      spawnWorker: options.spawnWorker,
      onProgress: (si, sTested, off) => {
        perShardTested[si] = sTested
        const sumTested = perShardTested.reduce((a, b) => a + b, 0)
        const curOffsets = handle.getCurrentOffsets()
        curOffsets[si] = off
        setState(job.id, { testedCount: sumTested, offsets: curOffsets.map((x) => x.toString()) })
        emitCheckpoint(job.id, curOffsets, sumTested, 'running')
        emitUpdate()
      },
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
    setState(job.id, {
      status: 'running',
      engineMode: handle.engineMode,
      workerCount: effectiveWorkers,
      offsets: offsets.map((x) => x.toString()),
    })
    return true
  }

  const pump = (): void => {
    if (disposed) return
    while (queue.length > 0 && usedWorkers < budget) {
      const nextJob = queue[0]
      const free = budget - usedWorkers
      const fixedWc = nextJob.savedShards?.length ?? 0
      const requestedWc = nextJob.workerCount !== undefined ? clampWorkerCount(nextJob.workerCount, options.hardwareConcurrency) : 0
      const targetWc = fixedWc > 0 ? fixedWc : requestedWc
      if (targetWc > 0 && handles.size > 0 && free < targetWc) break
      const alloc = targetWc > 0 ? Math.min(free, targetWc) : Math.max(1, Math.floor(free / Math.max(1, queue.length)))
      queue.shift()
      startJob(nextJob, Math.max(1, fixedWc > 0 ? fixedWc : alloc))
    }
    emitUpdate()
    maybeFinishAll()
  }

  const stopJob = (jobId: string): void => {
    const qIdx = queue.findIndex((j) => j.id === jobId)
    if (qIdx >= 0) {
      queue.splice(qIdx, 1)
      const st = setState(jobId, { status: 'stopped' })
      options.onJobDone?.(st)
      emitUpdate()
      maybeFinishAll()
      return
    }
    const h = handles.get(jobId)
    if (!h) return
    const curOffsets = h.getCurrentOffsets()
    h.stop()
    handles.delete(jobId)
    usedWorkers = Math.max(0, usedWorkers - (shardMaps.get(jobId)?.length ?? 1))
    const st = setState(jobId, { status: 'stopped', offsets: curOffsets.map((x) => x.toString()) })
    emitCheckpoint(jobId, curOffsets, st.testedCount, 'stopped')
    options.onJobDone?.(st)
    pump()
  }

  return {
    budget,
    start: pump,
    stopJob,
    stopAll: (): void => { disposed = true; for (const j of [...options.jobs]) stopJob(j.id) },
    getStates: snapshot,
  }
}
