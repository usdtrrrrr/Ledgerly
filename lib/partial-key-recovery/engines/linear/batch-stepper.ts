// lib/partial-key-recovery/batch-stepper.ts — Zero-alloc Keccak-256 & 256-batched affine stepper reusing Vanity's pipeline
import { privateKeyToAddress } from 'viem/accounts'
import {
  addAffinePoints,
  BATCH_INVERSION_SIZE,
  createReusableKeccak256Pub64Hasher,
  stepAffineTableBatch,
  writeFieldElementBytes32,
  type AffinePoint,
} from '../../../vanity-batch-affine'
import {
  BASE_POINT,
  buildPkrAffinePlan,
  bytes20EqualDigest,
  CURVE_N,
  digestToAddressLower,
  parseAddrBytes20,
  tag32Of20,
} from './batch-affine-math'
import { indexToFillIn, materializePrivateKey } from '../../enumerator'
import type { ParsedKeyTemplate } from '../../recovery-types'
import { fillChunkSkipMask, normalizePkrMaxRepeat } from '../../repeat-filter'

const ZERO = BigInt(0), ONE = BigInt(1)

export interface StepSliceMatch { readonly index: bigint; readonly privateKey: string; readonly address: string }
export interface StepSliceResult {
  readonly nextOffset: bigint; readonly stepsDone: number; readonly skippedCount: number
  readonly stoppedOnTarget: boolean; readonly latestAddress: string | null; readonly latestIndex: bigint | null
}

const buildOwnBucketMap = (targetBytes: Uint8Array | null, matchAddresses?: readonly string[]): Map<number, Uint8Array[]> => {
  const buckets = new Map<number, Uint8Array[]>()
  if (targetBytes || !matchAddresses?.length) return buckets
  for (const addr of matchAddresses) {
    const b = parseAddrBytes20(addr)
    if (!b) continue
    const tag = tag32Of20(b, 0)
    const arr = buckets.get(tag)
    if (arr) arr.push(b)
    else buckets.set(tag, [b])
  }
  return buckets
}

export const createTemplateBatchStepper = (
  parsed: ParsedKeyTemplate,
  targetAddress?: string,
  matchAddresses?: readonly string[],
  maxRepeat?: number | null,
) => {
  const plan = buildPkrAffinePlan(parsed)
  const repeatLimit = normalizePkrMaxRepeat(maxRepeat)
  const tailBlockBig = BigInt(plan.tailBlockSize)
  const keccak = createReusableKeccak256Pub64Hasher()
  const pub64 = keccak.inputBuffer64
  const denoms = new Array<bigint>(BATCH_INVERSION_SIZE).fill(ZERO)
  const outX = new Array<bigint>(BATCH_INVERSION_SIZE).fill(ZERO)
  const outY = new Array<bigint>(BATCH_INVERSION_SIZE).fill(ZERO)
  const skipBuf = repeatLimit !== null ? new Uint8Array(BATCH_INVERSION_SIZE) : null
  const targetBytes = targetAddress ? parseAddrBytes20(targetAddress) : null
  const targetTag32 = targetBytes ? tag32Of20(targetBytes, 0) : 0
  const ownBuckets = buildOwnBucketMap(targetBytes, matchAddresses)
  const hasOwnBuckets = ownBuckets.size > 0
  const upperDigits = new Array<number>(plan.upperSlots.length).fill(0)
  let expectedCur: bigint | null = null, blockBaseScalar = ZERO, blockAnchor: AffinePoint | null = null

  const syncBlockState = (blockIdx: bigint): void => {
    let rem = blockIdx, scalar = plan.baseFixedScalar
    for (let u = plan.upperSlots.length - 1; u >= 0; u -= 1) {
      const radix = BigInt(plan.upperSlots[u].radix)
      const d = Number(rem % radix)
      rem /= radix; upperDigits[u] = d
      if (d > 0) scalar += BigInt(d) * plan.upperWeights[u]
    }
    blockBaseScalar = scalar
    const anchorScalar = (scalar - plan.stepShift + CURVE_N) % CURVE_N
    if (anchorScalar === ZERO) { blockAnchor = null; return }
    const pt = BASE_POINT.multiply(anchorScalar).toAffine()
    blockAnchor = { x: pt.x, y: pt.y }
  }
  const advanceToNextBlock = (): boolean => {
    for (let u = upperDigits.length - 1; u >= 0; u -= 1) {
      if (upperDigits[u] + 1 < plan.upperSlots[u].radix) {
        upperDigits[u] += 1
        for (let j = u + 1; j < upperDigits.length; j += 1) upperDigits[j] = 0
        blockBaseScalar += plan.upperCarryScalars[u]
        blockAnchor = addAffinePoints(blockAnchor, plan.upperCarryPoints[u])
        return true
      }
    }
    return false
  }

  const scalarInBlock = (sub: number): bigint => {
    if (plan.tailSlotCount === 0) return blockBaseScalar
    if (plan.tailSlotCount === 1) return blockBaseScalar + BigInt(sub) * plan.tailWeights[0]
    return blockBaseScalar + BigInt((sub >> 4) & 0xf) * plan.tailWeights[0] + BigInt(sub & 0xf) * plan.tailWeights[1]
  }

  // Confirmed target verification never discards a candidate by maxRepeat.
  const verifyMatchAt = (index: bigint, derivedLower: string): StepSliceMatch | null => {
    const fillIn = indexToFillIn(index, parsed.slots)
    const rawKey = materializePrivateKey(parsed.normalizedTemplate, parsed.slots, fillIn)
    const cleanHex = rawKey.startsWith('0x') ? rawKey.slice(2) : rawKey
    if (privateKeyToAddress(`0x${cleanHex}`).toLowerCase() !== derivedLower) return null
    return { index, privateKey: rawKey, address: derivedLower }
  }

  const checkDigestMatch = (index: bigint, digest: Uint8Array): StepSliceMatch | null => {
    const tag = tag32Of20(digest, 12)
    if (targetBytes) {
      return tag === targetTag32 && bytes20EqualDigest(targetBytes, digest)
        ? verifyMatchAt(index, digestToAddressLower(digest))
        : null
    }
    if (!hasOwnBuckets) return null
    const bucket = ownBuckets.get(tag)
    if (!bucket) return null
    for (const candidate of bucket) {
      if (bytes20EqualDigest(candidate, digest)) return verifyMatchAt(index, digestToAddressLower(digest))
    }
    return null
  }

  const stepSlice = (
    startOffset: bigint,
    endOffset: bigint,
    stepBudget: number,
    onMatch: (match: StepSliceMatch) => void,
  ): StepSliceResult => {
    let cur = startOffset
    const limit = cur + BigInt(stepBudget) < endOffset ? cur + BigInt(stepBudget) : endOffset
    let stepsDone = 0, skippedCount = 0
    let latestAddress: string | null = null, latestIndex: bigint | null = null

    while (cur < limit) {
      if (expectedCur !== cur) syncBlockState(cur / tailBlockBig)
      const sub = Number(cur % tailBlockBig)
      const remBlock = plan.tailBlockSize - sub
      const remLimit = Number(limit - cur)
      const chunkLen = remBlock < remLimit ? remBlock : remLimit
      const isSafeBlock = blockBaseScalar >= ONE && blockBaseScalar + plan.blockMaxOffset < CURVE_N && plan.tailSlotCount > 0
      if (skipBuf && repeatLimit !== null && fillChunkSkipMask(skipBuf, cur, chunkLen, parsed.slots, repeatLimit) === 0) {
        skippedCount += chunkLen; cur += BigInt(chunkLen)
        expectedCur = sub + chunkLen === plan.tailBlockSize ? (advanceToNextBlock() ? cur : null) : cur
        continue
      }

      if (isSafeBlock) stepAffineTableBatch(blockAnchor, plan.table, chunkLen, denoms, outX, outY, sub)
      let chunkSampled = false
      const evalOne = (i: number): StepSliceResult | null => {
        const itemIdx = cur + BigInt(i)
        stepsDone += 1
        let digest: Uint8Array | null = null
        if (isSafeBlock) {
          writeFieldElementBytes32(pub64, 0, outX[i]); writeFieldElementBytes32(pub64, 32, outY[i])
          digest = keccak.hashInputBufferView()
        } else {
          const s = scalarInBlock(sub + i)
          if (s >= ONE && s < CURVE_N) {
            const pt = BASE_POINT.multiply(s).toAffine()
            writeFieldElementBytes32(pub64, 0, pt.x); writeFieldElementBytes32(pub64, 32, pt.y)
            digest = keccak.hashInputBufferView()
          }
        }
        if (!digest) return null
        if (!isSafeBlock || i === chunkLen - 1 || (repeatLimit !== null && !chunkSampled)) {
          latestAddress = digestToAddressLower(digest); latestIndex = itemIdx; chunkSampled = true
        }
        const hit = checkDigestMatch(itemIdx, digest)
        if (hit) {
          onMatch(hit)
          if (targetBytes) {
            expectedCur = null
            return { nextOffset: itemIdx + ONE, stepsDone, skippedCount, stoppedOnTarget: true, latestAddress: hit.address, latestIndex: itemIdx }
          }
        }
        return null
      }

      if (skipBuf) {
        for (let i = 0; i < chunkLen; i += 1) {
          if (skipBuf[i] === 1) { skippedCount += 1; continue }
          const stop = evalOne(i); if (stop) return stop
        }
      } else {
        for (let i = 0; i < chunkLen; i += 1) { const stop = evalOne(i); if (stop) return stop }
      }

      cur += BigInt(chunkLen)
      expectedCur = sub + chunkLen === plan.tailBlockSize ? (advanceToNextBlock() ? cur : null) : cur
    }

    return { nextOffset: cur, stepsDone, skippedCount, stoppedOnTarget: false, latestAddress, latestIndex }
  }

  return { stepSlice }
}
