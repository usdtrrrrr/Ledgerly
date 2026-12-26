// lib/partial-key-recovery/multi-job-types.ts — Shared types and shard/checkpoint helpers for multi-job recovery coordination
import { getVanitySessionWorkerCap } from '@/lib/vanity-perf-mode'
import type { RecoveryBlockClient } from '../sync/block-sync'
import { createRecoveryCursor } from '../cursor'
import type { RecoveryEngineMode, ShardRangeCheckpoint } from '../history/history-types'
import type { KeyGranularity, KeyRecoveryShard } from '../recovery-types'
import { createRecoveryShards } from '../sharding'

export type MultiJobStatus = 'queued' | 'running' | 'paused' | 'stopped' | 'finished' | 'matched' | 'error'

export interface MultiJobDefinition {
  readonly id: string
  readonly template: string
  readonly granularity: KeyGranularity
  readonly workerCount?: number
  readonly targetAddress?: string
  readonly targetPublicKey?: string
  readonly matchAddresses?: readonly string[]
  readonly savedShards?: readonly ShardRangeCheckpoint[]
  readonly maxRepeat?: number | null
  readonly wrapStartOffset?: string
}

export interface MultiJobCheckpoint {
  readonly jobId: string
  readonly workerCount: number
  readonly shards: readonly ShardRangeCheckpoint[]
  readonly testedCount: number
  readonly status: MultiJobStatus
  readonly wrapStartOffset?: string
}

export interface MultiJobMatch {
  readonly jobId: string
  readonly shardIndex: number
  readonly foundKey: string
  readonly derivedAddress: string
  readonly index: string
}

export interface MultiJobState {
  readonly id: string
  readonly status: MultiJobStatus
  readonly engineMode: RecoveryEngineMode
  readonly workerCount: number
  readonly testedCount: number
  readonly totalCombinations: string
  readonly offsets: readonly string[]
  readonly match: MultiJobMatch | null
  readonly error: string | null
}

export interface MultiJobCoordinatorOptions {
  readonly jobs: readonly MultiJobDefinition[]
  readonly hardwareConcurrency?: number
  readonly spawnWorker?: () => Worker
  readonly blockClientFactory?: (job: MultiJobDefinition, totalCombinations: bigint) => RecoveryBlockClient | null
  readonly onUpdate?: (states: readonly MultiJobState[]) => void
  readonly onCheckpoint?: (cp: MultiJobCheckpoint) => void
  readonly onMatch?: (match: MultiJobMatch) => void
  readonly onJobDone?: (state: MultiJobState) => void
  readonly onAllDone?: (states: readonly MultiJobState[]) => void
  readonly onProgress?: (
    jobId: string,
    shardIndex: number,
    tested: number,
    offset: bigint,
    rate: number,
    latestSample?: { readonly address: string; readonly offset: string; readonly timeMs: number; readonly fillIn?: string },
    skippedCount?: number,
  ) => void
  readonly onBsgsProgress?: (jobId: string, progress: { readonly phase: 'baby' | 'giant'; readonly babyStepsBuilt: number; readonly babyStepsTotal: number; readonly giantStepsDone: number; readonly maxGiantSteps: number; readonly ratePerSec: number; readonly elapsedMs: number; readonly estMemoryKb: number }) => void
  readonly onKangarooProgress?: (jobId: string, totalJumps: number, ratePerSec: number, dpCount: number) => void
  readonly onJobStart?: (jobId: string, shards: readonly KeyRecoveryShard[], engineMode: RecoveryEngineMode, offsets: readonly bigint[]) => void
}

export const createInitialJobState = (job: MultiJobDefinition, totalCombinations: string): MultiJobState => ({
  id: job.id,
  status: 'queued',
  engineMode: 'linear',
  workerCount: job.savedShards?.length ? job.savedShards.length : 0,
  testedCount: 0,
  totalCombinations,
  offsets: [],
  match: null,
  error: null,
})

export const createCheckpointPayload = (
  jobId: string,
  shards: readonly KeyRecoveryShard[],
  offsets: readonly bigint[],
  testedCount: number,
  status: MultiJobStatus,
  wrapStartOffset?: string,
): MultiJobCheckpoint => ({
  jobId,
  workerCount: shards.length || 1,
  shards: buildShardCheckpoints(shards, offsets),
  testedCount,
  status,
  ...(wrapStartOffset && wrapStartOffset !== '0' ? { wrapStartOffset } : {}),
})

export const getDefaultWorkerBudget = (hardwareConcurrency?: number): number => {
  if (hardwareConcurrency === undefined) {
    return getVanitySessionWorkerCap().cap
  }
  return Math.max(1, Math.floor((Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 ? hardwareConcurrency : 2) - 1))
}

export const resolveSingleRunWorkerLimits = (
  syncedWorkerCount: number,
  maxWorkerCount?: number,
): { maxWorkers: number; syncedWorkersCount: number } => {
  const rawDef = Math.max(1, Math.floor(syncedWorkerCount || 1))
  const maxWorkers = maxWorkerCount !== undefined
    ? Math.max(1, Math.min(16, Math.floor(maxWorkerCount || 1)))
    : Math.max(rawDef, getVanitySessionWorkerCap().cap)
  return { maxWorkers, syncedWorkersCount: Math.min(maxWorkers, rawDef) }
}

export const clampWorkerCount = (requested: number | undefined, hardwareConcurrency?: number): number => {
  const max = getDefaultWorkerBudget(hardwareConcurrency)
  if (requested === undefined || !Number.isFinite(requested)) return max
  return Math.max(1, Math.min(max, Math.floor(requested)))
}

export const buildShardCheckpoints = (
  shards: readonly KeyRecoveryShard[],
  offsets: readonly bigint[],
): ShardRangeCheckpoint[] =>
  shards.map((sh, i) => {
    const cur = createRecoveryCursor(sh, offsets[i] ?? sh.startIndex)
    const remaining = cur.endIndex - cur.currentOffset
    return {
      shardIndex: cur.shardIndex,
      startIndex: cur.startIndex.toString(),
      endIndex: cur.endIndex.toString(),
      currentOffset: cur.currentOffset.toString(),
      nextStartIndex: cur.isExhausted ? cur.endIndex.toString() : cur.currentOffset.toString(),
      remaining: remaining.toString(),
      isComplete: cur.isExhausted,
    }
  })

export const resolveJobShards = (
  job: MultiJobDefinition,
  total: bigint,
  allocWorkers: number,
): { shards: KeyRecoveryShard[]; offsets: bigint[] } => {
  if (job.savedShards && job.savedShards.length > 0) {
    const sorted = [...job.savedShards].sort((a, b) => a.shardIndex - b.shardIndex)
    const shards: KeyRecoveryShard[] = sorted.map((s) => ({
      shardIndex: s.shardIndex,
      totalShards: sorted.length,
      startIndex: BigInt(s.startIndex),
      endIndex: BigInt(s.endIndex),
      totalKeys: BigInt(s.endIndex) - BigInt(s.startIndex),
    }))
    return { shards, offsets: sorted.map((s) => BigInt(s.currentOffset)) }
  }
  const shards = createRecoveryShards(total, allocWorkers)
  return { shards, offsets: shards.map((s) => s.startIndex) }
}
