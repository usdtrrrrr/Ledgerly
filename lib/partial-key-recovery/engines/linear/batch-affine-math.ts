// lib/partial-key-recovery/batch-affine-math.ts — 256-batched secp256k1 block plan, carry deltas & digest helpers reusing Vanity pipeline
import { secp256k1 } from '@noble/curves/secp256k1'
import {
  buildNormalizedAffineTable,
  GENERATOR_AFFINE_TABLE,
  type AffinePoint,
  type SecpProjectivePoint,
} from '../../../vanity-batch-affine'
import { digestToAddressLowerBody } from '../../../vanity-byte-matcher'
import type { BlankSlot, ParsedKeyTemplate } from '../../recovery-types'
import { normalizeTargetAddressInput } from '../../target-normalizer'

export const CURVE_N = secp256k1.CURVE.n
export const BASE_POINT = secp256k1.ProjectivePoint.BASE

const ZERO = BigInt(0)
const ONE = BigInt(1)
const FOUR = BigInt(4)
const SIXTEEN = BigInt(16)

export interface PkrAffinePlan {
  readonly tailBlockSize: number
  readonly tailSlotCount: number
  readonly tailWeights: readonly bigint[]
  readonly stepShift: bigint
  readonly blockMaxOffset: bigint
  readonly table: ReadonlyArray<AffinePoint>
  readonly baseFixedScalar: bigint
  readonly upperSlots: readonly BlankSlot[]
  readonly upperWeights: readonly bigint[]
  readonly upperCarryScalars: readonly bigint[]
  readonly upperCarryPoints: readonly (AffinePoint | null)[]
}

export const parseAddrBytes20 = (addr: string): Uint8Array | null => {
  const checked = normalizeTargetAddressInput(addr)
  if (checked.kind !== 'address') return null
  const clean = checked.bareHex
  const out = new Uint8Array(20)
  for (let i = 0; i < 20; i += 1) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  return out
}

export const tag32Of20 = (buf: Uint8Array, off: number): number =>
  (((buf[off] ?? 0) << 24) | ((buf[off + 1] ?? 0) << 16) | ((buf[off + 2] ?? 0) << 8) | (buf[off + 3] ?? 0)) >>> 0

export const bytes20EqualDigest = (target: Uint8Array, digest: Uint8Array): boolean => {
  for (let i = 0; i < 20; i += 1) {
    if (target[i] !== digest[12 + i]) return false
  }
  return true
}

export const digestToAddressLower = (digest: Uint8Array): string =>
  `0x${digestToAddressLowerBody(digest)}`

const buildLinearTable = (stepScalar: bigint, size: number): AffinePoint[] => {
  const stepPt = BASE_POINT.multiply(stepScalar % CURVE_N)
  const pts: SecpProjectivePoint[] = new Array<SecpProjectivePoint>(size)
  let acc = stepPt
  for (let i = 0; i < size; i += 1) {
    pts[i] = acc
    if (i + 1 < size) acc = acc.add(stepPt)
  }
  return buildNormalizedAffineTable(pts)
}

const buildTwoNibbleTable = (wHi: bigint, wLo: bigint): AffinePoint[] => {
  const pLo = BASE_POINT.multiply(wLo % CURVE_N)
  const pHi = BASE_POINT.multiply(wHi % CURVE_N)
  const loRow: SecpProjectivePoint[] = new Array<SecpProjectivePoint>(16)
  let accLo = pLo
  for (let i = 0; i < 16; i += 1) {
    loRow[i] = accLo
    if (i + 1 < 16) accLo = accLo.add(pLo)
  }
  const pts: SecpProjectivePoint[] = new Array<SecpProjectivePoint>(256)
  for (let i = 0; i < 16; i += 1) pts[i] = loRow[i]
  let accHi = pHi
  for (let d1 = 1; d1 < 16; d1 += 1) {
    const base = d1 * 16
    for (let d0 = 0; d0 < 16; d0 += 1) pts[base + d0] = accHi.add(loRow[d0])
    if (d1 + 1 < 16) accHi = accHi.add(pHi)
  }
  return buildNormalizedAffineTable(pts)
}

export const buildPkrAffinePlan = (parsed: ParsedKeyTemplate): PkrAffinePlan => {
  const baseFixedScalar = BigInt(`0x${parsed.normalizedTemplate.replaceAll('_', '0')}`)
  const slots = parsed.slots
  const weights = slots.map((s) => ONE << (FOUR * BigInt(Math.max(0, 64 - (s.charOffset + s.charLength)))))
  if (slots.length === 0) {
    return {
      tailBlockSize: 1, tailSlotCount: 0, tailWeights: [], stepShift: ZERO, blockMaxOffset: ZERO,
      table: [], baseFixedScalar, upperSlots: [], upperWeights: [], upperCarryScalars: [], upperCarryPoints: [],
    }
  }

  const k = slots.length
  const lastSlot = slots[k - 1]
  const tailSlotCount = lastSlot.radix === 256 || k === 1 ? 1 : 2
  const tailBlockSize = lastSlot.radix === 256 || k >= 2 ? 256 : 16
  const tailWeights = tailSlotCount === 2 ? [weights[k - 2], weights[k - 1]] : [weights[k - 1]]
  const stepShift = weights[k - 1]
  const blockMaxOffset = tailSlotCount === 2
    ? BigInt(15) * weights[k - 2] + BigInt(15) * weights[k - 1]
    : BigInt(tailBlockSize - 1) * weights[k - 1]

  let table: ReadonlyArray<AffinePoint>
  if (tailSlotCount === 1) {
    table = stepShift === ONE && tailBlockSize === 256
      ? GENERATOR_AFFINE_TABLE
      : buildLinearTable(stepShift, tailBlockSize)
  } else {
    table = stepShift === ONE && weights[k - 2] === SIXTEEN
      ? GENERATOR_AFFINE_TABLE
      : buildTwoNibbleTable(weights[k - 2], weights[k - 1])
  }

  const upperCount = k - tailSlotCount
  const upperSlots = slots.slice(0, upperCount)
  const upperWeights = weights.slice(0, upperCount)
  const upperCarryScalars: bigint[] = new Array<bigint>(upperCount)
  const upperCarryPoints: (AffinePoint | null)[] = new Array<AffinePoint | null>(upperCount)
  for (let u = 0; u < upperCount; u += 1) {
    let delta = upperWeights[u]
    for (let j = u + 1; j < upperCount; j += 1) {
      delta -= BigInt(upperSlots[j].radix - 1) * upperWeights[j]
    }
    upperCarryScalars[u] = delta
    const mod = ((delta % CURVE_N) + CURVE_N) % CURVE_N
    if (mod === ZERO) {
      upperCarryPoints[u] = null
    } else {
      const aff = BASE_POINT.multiply(mod).toAffine()
      upperCarryPoints[u] = { x: aff.x, y: aff.y }
    }
  }

  return {
    tailBlockSize, tailSlotCount, tailWeights, stepShift, blockMaxOffset, table,
    baseFixedScalar, upperSlots, upperWeights, upperCarryScalars, upperCarryPoints,
  }
}
