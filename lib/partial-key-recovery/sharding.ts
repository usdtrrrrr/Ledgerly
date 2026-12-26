// lib/partial-key-recovery/sharding.ts — Partition combination space into contiguous non-overlapping shards for worker distribution
import type { KeyRecoveryShard } from './recovery-types'

const ZERO_BIGINT = BigInt(0)

export const createRecoveryShards = (
  totalCombinations: bigint,
  requestedShardCount: number,
): KeyRecoveryShard[] => {
  if (requestedShardCount < 1) {
    throw new RangeError(
      `Shard count must be at least 1 (got ${requestedShardCount})`,
    )
  }
  if (totalCombinations < ZERO_BIGINT) {
    throw new RangeError(
      `Total combinations cannot be negative (${totalCombinations})`,
    )
  }
  if (totalCombinations === ZERO_BIGINT) {
    return []
  }

  const effectiveShardCount =
    totalCombinations < BigInt(requestedShardCount)
      ? Number(totalCombinations)
      : requestedShardCount

  const shards: KeyRecoveryShard[] = []
  const countBigInt = BigInt(effectiveShardCount)

  for (let s = 0; s < effectiveShardCount; s += 1) {
    const startIndex = (BigInt(s) * totalCombinations) / countBigInt
    const endIndex = (BigInt(s + 1) * totalCombinations) / countBigInt
    shards.push({
      shardIndex: s,
      totalShards: effectiveShardCount,
      startIndex,
      endIndex,
      totalKeys: endIndex - startIndex,
    })
  }

  return shards
}

export const findShardForIndex = (
  index: bigint,
  shards: readonly KeyRecoveryShard[],
): KeyRecoveryShard | undefined => {
  for (const shard of shards) {
    if (index >= shard.startIndex && index < shard.endIndex) {
      return shard
    }
  }
  return undefined
}

export interface PhysicalIndexSlice {
  readonly startIndex: bigint
  readonly endIndex: bigint
  readonly logicalStart: bigint
}

/** Clamps a requested start offset into [0, totalCombinations - 1] (returns 0n when unset or total <= 1). */
export const normalizeStartOffset = (
  raw: bigint | string | number | null | undefined,
  totalCombinations: bigint,
): bigint => {
  if (totalCombinations <= BigInt(1) || raw === null || raw === undefined || raw === '') {
    return ZERO_BIGINT
  }
  let val = ZERO_BIGINT
  try {
    if (typeof raw === 'bigint') val = raw
    else if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) return ZERO_BIGINT
      val = BigInt(Math.floor(raw))
    } else {
      const cleaned = raw.trim().replaceAll(',', '')
      if (!cleaned || !/^-?\d+$/.test(cleaned)) return ZERO_BIGINT
      val = BigInt(cleaned)
    }
  } catch {
    return ZERO_BIGINT
  }
  if (val <= ZERO_BIGINT) return ZERO_BIGINT
  const max = totalCombinations - BigInt(1)
  return val > max ? max : val
}

/** Converts a percentage in [0, 100] to a start offset in [0, totalCombinations - 1]. */
export const computeStartOffsetFromPercent = (
  percent: number,
  totalCombinations: bigint,
): bigint => {
  if (totalCombinations <= BigInt(1) || !Number.isFinite(percent)) return ZERO_BIGINT
  const clamped = Math.max(0, Math.min(100, percent))
  if (clamped === 0) return ZERO_BIGINT
  const max = totalCombinations - BigInt(1)
  if (clamped === 100) return max
  const bps = BigInt(Math.round(clamped * 100))
  const computed = (totalCombinations * bps) / BigInt(10_000)
  return computed > max ? max : computed
}

/** Computes a display percentage (0–100) for a given start offset within totalCombinations. */
export const computePercentFromStartOffset = (
  offset: bigint,
  totalCombinations: bigint,
): number => {
  if (totalCombinations <= BigInt(1) || offset <= ZERO_BIGINT) return 0
  const max = totalCombinations - BigInt(1)
  if (offset >= max) return 100
  const bps = (offset * BigInt(10_000)) / totalCombinations
  return Math.round(Number(bps)) / 100
}

/** Maps a logical index L in [0, totalCombinations) to its physical key index (wrapOffset + L) mod totalCombinations. */
export const mapLogicalToPhysicalIndex = (
  logicalIndex: bigint,
  wrapOffset: bigint,
  totalCombinations: bigint,
): bigint => {
  if (totalCombinations <= ZERO_BIGINT || wrapOffset <= ZERO_BIGINT) return logicalIndex
  return (wrapOffset + logicalIndex) % totalCombinations
}

/** Maps a logical half-open slice [logicalStart, logicalEnd) to 1 or 2 contiguous physical slices wrapped around totalCombinations. */
export const mapLogicalSliceToPhysical = (
  logicalStart: bigint,
  logicalEnd: bigint,
  wrapOffset: bigint,
  totalCombinations: bigint,
): PhysicalIndexSlice[] => {
  if (logicalEnd <= logicalStart || totalCombinations <= ZERO_BIGINT) return []
  const shift = normalizeStartOffset(wrapOffset, totalCombinations)
  if (shift === ZERO_BIGINT) {
    return [{ startIndex: logicalStart, endIndex: logicalEnd, logicalStart }]
  }
  const physStart = shift + logicalStart
  const physEnd = shift + logicalEnd
  if (physEnd <= totalCombinations) {
    return [{ startIndex: physStart, endIndex: physEnd, logicalStart }]
  }
  if (physStart >= totalCombinations) {
    return [{ startIndex: physStart - totalCombinations, endIndex: physEnd - totalCombinations, logicalStart }]
  }
  const firstLen = totalCombinations - physStart
  return [
    { startIndex: physStart, endIndex: totalCombinations, logicalStart },
    { startIndex: ZERO_BIGINT, endIndex: physEnd - totalCombinations, logicalStart: logicalStart + firstLen },
  ]
}

