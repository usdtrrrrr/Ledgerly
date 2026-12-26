// lib/partial-key-recovery/repeat-filter.ts — Optional max-repeat pre-check on filled blank-position hex chars only (reusing Vanity maxRepeat semantics)
import { hasExcessiveHexRepeat } from '../vanity-exclusions'
import type { BlankSlot } from './recovery-types'

export type PkrMaxRepeat = 1 | 2 | 3 | 4

export const PKR_MAX_REPEAT_VALUES: readonly PkrMaxRepeat[] = [1, 2, 3, 4]

export const normalizePkrMaxRepeat = (raw: number | null | undefined): PkrMaxRepeat | null => {
  if (raw === null || raw === undefined) return null
  if (raw === 1 || raw === 2 || raw === 3 || raw === 4) return raw
  return null
}

/** Reuses Vanity's hasExcessiveHexRepeat directly on a filled blank-position string. */
export const doesBlankFillExceedMaxRepeat = (fillIn: string, maxRepeat: number | null | undefined): boolean => {
  const limit = normalizePkrMaxRepeat(maxRepeat)
  if (limit === null) return false
  return hasExcessiveHexRepeat(fillIn.toLowerCase(), limit)
}

/**
 * Zero-allocation check on a candidate's blank-position digits directly from its numeric index.
 * Matches `hasExcessiveHexRepeat(indexToFillIn(index, slots), maxRepeat)` exactly for both
 * nibble (1 hex char/slot) and byte (2 hex chars/slot) granularities.
 */
export const indexExceedsMaxRepeat = (
  index: bigint,
  slots: readonly BlankSlot[],
  maxRepeat: PkrMaxRepeat,
): boolean => {
  const slotCount = slots.length
  if (slotCount === 0) return false
  const totalNibbles = slots[0]?.radix === 256 ? slotCount * 2 : slotCount
  if (totalNibbles <= maxRepeat) return false

  const isByte = slots[0]?.radix === 256
  const nibbles = isByte ? 8 : 4
  const shiftBig = BigInt(nibbles)
  const maskBig = BigInt(isByte ? 0xff : 0x0f)

  let rem = index
  let prev = -1
  let runLen = 0
  for (let i = slotCount - 1; i >= 0; i -= 1) {
    const d = Number(rem & maskBig)
    rem >>= shiftBig
    if (isByte) {
      const lo = d & 0x0f
      if (lo === prev) {
        runLen += 1
        if (runLen > maxRepeat) return true
      } else {
        prev = lo
        runLen = 1
      }
      const hi = (d >> 4) & 0x0f
      if (hi === prev) {
        runLen += 1
        if (runLen > maxRepeat) return true
      } else {
        prev = hi
        runLen = 1
      }
    } else {
      if (d === prev) {
        runLen += 1
        if (runLen > maxRepeat) return true
      } else {
        prev = d
        runLen = 1
      }
    }
  }
  return false
}

/** Populates skipBuf[0..chunkLen) with 1 for repeat-exceeding indices and returns valid (unskipped) count. */
export const fillChunkSkipMask = (
  skipBuf: Uint8Array,
  startIndex: bigint,
  chunkLen: number,
  slots: readonly BlankSlot[],
  maxRepeat: PkrMaxRepeat,
): number => {
  let validCount = 0
  for (let i = 0; i < chunkLen; i += 1) {
    const skip = indexExceedsMaxRepeat(startIndex + BigInt(i), slots, maxRepeat)
    skipBuf[i] = skip ? 1 : 0
    if (!skip) validCount += 1
  }
  return validCount
}

