// lib/vanity-runner.ts — Unified dispatcher to run raw-key or seed-12 vanity worker pools with Together and One-by-one modes
import { createVanityWorkerPool, type VanityPoolStatsSnapshot } from '@/lib/vanity-pool'
import { createVanitySeedWorkerPool, type CreateVanitySeedWorkerPoolOptions } from '@/lib/vanity-seed-pool'
import {
  verifyAndFormatMatch,
  type ActiveWorkerPattern,
  type CompiledVanityPattern,
  type VanityCandidateSample,
  type VanityPerPatternCounters,
  type VanityStopMode,
  type VanityStopReason,
} from '@/lib/vanity'
import type { VanityPlanRunMode } from '@/lib/vanity-plan'
import { verifySeedMatchWithViem } from '@/lib/vanity-seed-core'
import { normalizeVanitySeedWordCount, type VanitySeedWordCount } from '@/lib/vanity-seed-words'
import type { VanitySeedScanMode } from '@/lib/vanity-seed-worker'
import {
  buildOneByOneQueueUnits,
  buildTargetGroupMetaFields,
  resolveMatchedLabels,
  resolveMatchedSourceMeta,
  resolvePoolExclusions,
} from '@/lib/vanity-pool-helpers'
import type { VanityExclusionConfig } from '@/lib/vanity-exclusions'
import { getSharedVanityProgressReporter } from '@/lib/vanity-progress-client'
import type { VanityMatchEntry } from '@/lib/vanity-sync'

export interface VanityRunnerProgressStats {
  totalNearMisses: number
  perPatternStats: VanityPerPatternCounters
  bestMatch: VanityCandidateSample | null
  perWorkerSpeeds?: number[]; perWorkerAttempts?: number[]; perWorkerSeedSpeeds?: number[]
  totalSeedsSpeed?: number
}

export interface StartVanityPoolOptions {
  generationMode: 'raw-key' | 'seed-12'
  seedScanMode: VanitySeedScanMode
  seedWordCount?: VanitySeedWordCount
  patterns: CompiledVanityPattern[]
  workerCount: number
  stopMode: VanityStopMode
  targetMatches: number
  targetSeconds: number
  maxRunMinutes: number
  maxAttemptsCap: number
  planRunMode?: VanityPlanRunMode
  dropFulfilledPatterns?: boolean
  exclusions?: VanityExclusionConfig
  spawnWorker: () => Worker
  spawnSeedWorker: () => Worker
  runId: string
  onProgress: (total: number, rate: number, elapsed: number, stats?: VanityRunnerProgressStats) => void
  onSample?: (sample: VanityCandidateSample, workerSpeed: number, stats: VanityRunnerProgressStats, workerIndex?: number) => void
  onMatch: (entry: VanityMatchEntry) => void
  onStopped: (total: number, elapsed: number, reason: VanityStopReason) => void
  onError: (message: string) => void
}

export const startVanityPool = (options: StartVanityPoolOptions): { stop: () => void } => {
  const {
    generationMode, seedScanMode, seedWordCount, patterns, workerCount, stopMode, targetMatches, targetSeconds,
    maxRunMinutes, maxAttemptsCap, planRunMode = 'together', dropFulfilledPatterns = false,
    spawnWorker, spawnSeedWorker, runId, onProgress, onSample, onMatch, onStopped, onError,
  } = options
  const resolvedWordCount = normalizeVanitySeedWordCount(seedWordCount)
  const { config: resolvedExclusions, compiled: compiledExclusions } = resolvePoolExclusions(options.exclusions)
  const queueUnits = buildOneByOneQueueUnits(patterns, planRunMode)
  const isOneByOne = planRunMode === 'one-by-one' && queueUnits.length > 1
  let queueIndex = 0
  let currentPatternHits = 0
  const initialActive: ActiveWorkerPattern[] = isOneByOne ? queueUnits[0] : patterns
  let poolHandle: { stop: () => void; updatePatterns: (next: ActiveWorkerPattern[]) => void } | null = null

  const getUnitGoal = (unit: readonly ActiveWorkerPattern[]): number =>
    Math.max(1, unit[0]?.targetGroupTargetMatches ?? unit[0]?.targetMatches ?? 1)

  const advanceOneByOneIfSatisfied = (qualified?: boolean): boolean => {
    if (!isOneByOne || qualified === false) return false
    const unit = queueUnits[queueIndex] ?? []
    const goal = getUnitGoal(unit)
    currentPatternHits += 1
    if (currentPatternHits < goal) return false
    queueIndex += 1; currentPatternHits = 0
    if (queueIndex >= queueUnits.length) { poolHandle?.stop(); return true }
    poolHandle?.updatePatterns(queueUnits[queueIndex])
    return false
  }

  if (generationMode === 'seed-12') {
    const seedOptions: CreateVanitySeedWorkerPoolOptions = {
      patterns: initialActive,
      workerCount,
      scanMode: seedScanMode,
      wordCount: resolvedWordCount,
      targetMatches: isOneByOne ? queueUnits.reduce((s, u) => s + getUnitGoal(u), 0) : targetMatches,
      maxRunSeconds: maxRunMinutes * 60,
      maxAttempts: maxAttemptsCap,
      dropFulfilledPatterns: !isOneByOne && dropFulfilledPatterns,
      exclusions: resolvedExclusions,
      spawnWorker: spawnSeedWorker,
      onProgress: (total, rate, elapsed, seedsRate, stats) => {
        getSharedVanityProgressReporter().recordRunProgress(runId, total, 'seed-12')
        onProgress(total, rate, elapsed, {
          totalNearMisses: stats.totalNearMisses, perPatternStats: stats.perPatternStats, bestMatch: stats.bestMatch,
          perWorkerSpeeds: stats.perWorkerSpeeds, perWorkerAttempts: stats.perWorkerAttempts, perWorkerSeedSpeeds: stats.perWorkerSeedSpeeds, totalSeedsSpeed: seedsRate,
        })
      },
      onSample: (sample, workerSpeed, stats, workerIdx) =>
        onSample?.(sample, workerSpeed, {
          totalNearMisses: stats.totalNearMisses, perPatternStats: stats.perPatternStats, bestMatch: stats.bestMatch,
          perWorkerSpeeds: stats.perWorkerSpeeds, perWorkerAttempts: stats.perWorkerAttempts, perWorkerSeedSpeeds: stats.perWorkerSeedSpeeds, totalSeedsSpeed: stats.totalSeedsSpeed,
        }, workerIdx),
      onFound: (hit) => {
        let verified: string
        try { verified = verifySeedMatchWithViem(hit.mnemonic, hit.derivationPath, hit.address) } catch { return }
        const meta = resolveMatchedSourceMeta(patterns, hit.matchedPatternIds)
        const matchedLabels = resolveMatchedLabels(patterns, hit.matchedLabels, hit.matchedPatternIds)
        const entry: VanityMatchEntry = {
          id: `match-${Date.now()}-${hit.attempts}`, address: verified, matchedPattern: hit.matchedPattern,
          ...(hit.matchedLabel ? { matchedLabel: hit.matchedLabel } : {}),
          ...(hit.matchedPatternIds.length > 0 ? { matchedPatternIds: hit.matchedPatternIds } : {}),
          ...(matchedLabels.length > 0 ? { matchedLabels } : {}),
          highlightRanges: hit.highlightRanges,
          attempts: hit.attempts, elapsedMs: hit.elapsedMs, runId, secretType: 'seed',
          wordCount: hit.seedWordCount ?? resolvedWordCount,
          seedPhrase: hit.mnemonic, derivationPath: hit.derivationPath, accountIndex: hit.accountIndex, ...meta,
          ...buildTargetGroupMetaFields(hit),
        }
        onMatch(entry)
        advanceOneByOneIfSatisfied(hit.targetQualified)
      },
      onStopped: (total, elapsed, reason) => {
        void getSharedVanityProgressReporter().flushRunProgress(runId, total, 'seed-12')
        onStopped(total, elapsed, reason)
      },
      onError,
    }
    poolHandle = createVanitySeedWorkerPool(seedOptions)
    return poolHandle
  }

  poolHandle = createVanityWorkerPool({
    patterns: initialActive,
    workerCount,
    stopMode,
    targetMatches: isOneByOne ? queueUnits.reduce((s, u) => s + getUnitGoal(u), 0) : targetMatches,
    targetSeconds,
    maxRunSeconds: maxRunMinutes * 60,
    maxAttempts: maxAttemptsCap,
    dropFulfilledPatterns: !isOneByOne && dropFulfilledPatterns,
    exclusions: resolvedExclusions,
    spawnWorker,
    onProgress: (total, rate, elapsed, stats) => {
      getSharedVanityProgressReporter().recordRunProgress(runId, total, 'raw-key')
      onProgress(total, rate, elapsed, stats)
    },
    onSample,
    onFound: (
      address: string, privateKey: `0x${string}`, matchedPattern: string, highlightRanges: Array<[number, number]>,
      attempts: number, elapsed: number, _stats?: VanityPoolStatsSnapshot, matchedLabel?: string, matchedPatternIds?: string[],
      targetMeta?: { targetGroupId?: string; targetGroupLabel?: string; matchedRuleCount?: number; totalGroupRules?: number; targetQualified?: boolean; matchedLabels?: string[] }
    ) => {
      let verified: string
      try { verified = verifyAndFormatMatch(privateKey, address, patterns, compiledExclusions) } catch { return }
      const meta = resolveMatchedSourceMeta(patterns, matchedPatternIds)
      const resolvedLabels = resolveMatchedLabels(patterns, targetMeta?.matchedLabels, matchedPatternIds)
      const entry: VanityMatchEntry = {
        id: `match-${Date.now()}-${attempts}`, address: verified, privateKey, matchedPattern,
        ...(matchedLabel ? { matchedLabel } : {}),
        ...(matchedPatternIds && matchedPatternIds.length > 0 ? { matchedPatternIds } : {}),
        ...(resolvedLabels.length > 0 ? { matchedLabels: resolvedLabels } : {}),
        highlightRanges, attempts, elapsedMs: elapsed, runId, secretType: 'key', ...meta,
        ...buildTargetGroupMetaFields(targetMeta),
      }
      onMatch(entry)
      advanceOneByOneIfSatisfied(targetMeta?.targetQualified)
    },
    onStopped: (total, elapsed, reason) => {
      void getSharedVanityProgressReporter().flushRunProgress(runId, total, 'raw-key')
      onStopped(total, elapsed, reason)
    },
    onError,
  })
  return poolHandle
}
