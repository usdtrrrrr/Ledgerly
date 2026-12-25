// lib/vanity-pool-helpers.ts — Shared exclusion compilation, stats merging, target metadata, and queue helpers for vanity pools
import type {
  ActiveWorkerPattern,
  CompiledVanityPattern,
  VanityCandidateSample,
  VanityPerPatternCounters,
} from '@/lib/vanity'
import { loadStoredVanityExclusions, safeCompileExclusions } from '@/lib/vanity-exclusion-digest'
import { isAddressExcluded, type CompiledVanityExclusions, type VanityExclusionConfig } from '@/lib/vanity-exclusions'
import { scoreCandidatePrefix } from '@/lib/vanity-matcher'
import type { VanityPlanRunMode } from '@/lib/vanity-plan'

export interface VanityTargetGroupMetaFields {
  targetGroupId?: string
  targetGroupLabel?: string
  matchedRuleCount?: number
  totalGroupRules?: number
  targetQualified?: boolean
}

export interface ResolvedPoolExclusions {
  config: VanityExclusionConfig
  compiled: CompiledVanityExclusions
}

export const resolvePoolExclusions = (exclusions?: VanityExclusionConfig): ResolvedPoolExclusions => {
  const config = exclusions ?? loadStoredVanityExclusions()
  return { config, compiled: safeCompileExclusions(config) }
}

export const compilePoolExclusions = (exclusions?: VanityExclusionConfig | null): CompiledVanityExclusions =>
  safeCompileExclusions(exclusions)

export const isVanityAddressExcluded = (addressOrBody: string, compiled: CompiledVanityExclusions): boolean =>
  compiled.active && isAddressExcluded(addressOrBody, compiled)

export const clonePatternStats = (stats: VanityPerPatternCounters): VanityPerPatternCounters => {
  const out: VanityPerPatternCounters = {}
  for (const [k, v] of Object.entries(stats)) {
    out[k] = { tested: v.tested, hits: v.hits }
  }
  return out
}

export const mergeWorkerPatternStats = (
  knownPatternIds: Iterable<string>,
  patternStatsByWorker: readonly VanityPerPatternCounters[],
): VanityPerPatternCounters => {
  const merged: VanityPerPatternCounters = {}
  for (const patId of knownPatternIds) {
    merged[patId] = { tested: 0, hits: 0 }
  }
  for (const wStats of patternStatsByWorker) {
    for (const [patId, entry] of Object.entries(wStats)) {
      if (!merged[patId]) merged[patId] = { tested: 0, hits: 0 }
      merged[patId].tested += entry.tested
      merged[patId].hits += entry.hits
    }
  }
  return merged
}

export const pickBestVanitySample = (
  current: VanityCandidateSample | null,
  candidate: VanityCandidateSample | null | undefined,
): VanityCandidateSample | null => {
  if (candidate && (!current || candidate.matchedPrefixLen > current.matchedPrefixLen)) {
    return { ...candidate }
  }
  return current
}

export const buildTargetGroupMetaFields = (src?: VanityTargetGroupMetaFields): VanityTargetGroupMetaFields => {
  if (!src) return {}
  return {
    ...(src.targetGroupId ? { targetGroupId: src.targetGroupId } : {}),
    ...(src.targetGroupLabel ? { targetGroupLabel: src.targetGroupLabel } : {}),
    ...(src.matchedRuleCount !== undefined ? { matchedRuleCount: src.matchedRuleCount } : {}),
    ...(src.totalGroupRules !== undefined ? { totalGroupRules: src.totalGroupRules } : {}),
    ...(src.targetQualified !== undefined ? { targetQualified: src.targetQualified } : {}),
  }
}

export const buildSeedCandidateSample = (
  address: string,
  body: string,
  patterns: ActiveWorkerPattern[],
  accountIndex: number,
  attempts: number,
): { sample: VanityCandidateSample; isNearMiss: boolean } => {
  const score = scoreCandidatePrefix(body, patterns)
  const sample: VanityCandidateSample = {
    address,
    matchedPrefixLen: score.matchedPrefixLen,
    targetLen: score.targetLen,
    isNearMiss: score.isNearMiss,
    highlightRange: score.highlightRange,
    highlightRanges: score.highlightRanges,
    ...(score.matchedPatternId ? { matchedPatternId: score.matchedPatternId } : {}),
    ...(score.matchedPatternLabel ? { matchedPatternLabel: score.matchedPatternLabel } : {}),
    ...(score.matchedPatternIndex !== undefined ? { matchedPatternIndex: score.matchedPatternIndex } : {}),
    accountIndex,
    attempts,
  }
  return { sample, isNearMiss: score.isNearMiss }
}

export const resolveMatchedSourceMeta = (
  patterns: readonly CompiledVanityPattern[],
  matchedPatternIds?: readonly string[],
): { sourceAddress?: string; patternKind?: string; batchTag?: string } => {
  const matched = matchedPatternIds?.length
    ? patterns.find((p) => matchedPatternIds.includes(p.id))
    : patterns[0]
  if (!matched) return {}
  return {
    ...(matched.sourceAddress ? { sourceAddress: matched.sourceAddress } : {}),
    ...(matched.patternKind ? { patternKind: matched.patternKind } : { patternKind: matched.mode }),
    ...(matched.batchTag ? { batchTag: matched.batchTag } : {}),
  }
}

export const resolveMatchedLabels = (
  patterns: readonly CompiledVanityPattern[],
  explicitLabels: readonly string[] | undefined,
  matchedPatternIds: readonly string[] | undefined,
): string[] => {
  if (explicitLabels && explicitLabels.length > 0) return [...explicitLabels]
  return (matchedPatternIds ?? []).map((id) => patterns.find((p) => p.id === id)?.label ?? id)
}

export const broadcastPatternUpdate = (
  workers: readonly Worker[],
  allKnownPatterns: Map<string, ActiveWorkerPattern>,
  nextPatterns: readonly ActiveWorkerPattern[],
): ActiveWorkerPattern[] => {
  const copy = [...nextPatterns]
  for (const p of copy) allKnownPatterns.set(p.id, p)
  const cmd = { type: 'update-patterns', patterns: copy }
  for (const w of workers) w.postMessage(cmd)
  return copy
}

export const maybeEmitThrottledSample = (
  lastSampleByWorker: number[],
  workerIdx: number,
  intervalMs: number,
  emit: () => void,
): void => {
  const now = performance.now()
  if (now - lastSampleByWorker[workerIdx] < intervalMs) return
  lastSampleByWorker[workerIdx] = now
  emit()
}

export const buildOneByOneQueueUnits = (
  patterns: readonly CompiledVanityPattern[],
  planRunMode: VanityPlanRunMode,
): ActiveWorkerPattern[][] => {
  const queueUnits: ActiveWorkerPattern[][] = []
  if (planRunMode !== 'one-by-one' || patterns.length <= 1) return queueUnits
  const seenUnits = new Set<string>()
  for (const p of [...patterns].sort((a, b) => a.oddsOneIn - b.oddsOneIn)) {
    const uKey = p.targetGroupId ? `grp:${p.targetGroupId}` : `pat:${p.id}`
    if (seenUnits.has(uKey)) continue
    seenUnits.add(uKey)
    queueUnits.push(p.targetGroupId ? patterns.filter((x) => x.targetGroupId === p.targetGroupId) : [p])
  }
  return queueUnits
}
