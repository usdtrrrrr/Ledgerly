// lib/partial-key-recovery/engines/linear/step-logical.ts — Wrap-around logical-to-physical slice executor reusing mapLogicalSliceToPhysical
import { mapLogicalSliceToPhysical, normalizeStartOffset } from '../../sharding'
import type { StepSliceMatch, StepSliceResult } from './batch-stepper'

type StepSliceFn = (
  startOffset: bigint,
  endOffset: bigint,
  stepBudget: number,
  onMatch: (match: StepSliceMatch) => void,
) => StepSliceResult

export const stepLogicalSlice = (
  stepSlice: StepSliceFn,
  logicalStart: bigint,
  logicalEnd: bigint,
  stepBudget: number,
  wrapStartOffset: bigint,
  totalCombinations: bigint,
  onMatch: (match: StepSliceMatch) => void,
): StepSliceResult => {
  const shift = normalizeStartOffset(wrapStartOffset, totalCombinations)
  if (shift === BigInt(0)) {
    return stepSlice(logicalStart, logicalEnd, stepBudget, onMatch)
  }

  const limitLogical =
    logicalStart + BigInt(stepBudget) < logicalEnd
      ? logicalStart + BigInt(stepBudget)
      : logicalEnd

  const slices = mapLogicalSliceToPhysical(logicalStart, limitLogical, shift, totalCombinations)
  let stepsDone = 0
  let skippedCount = 0
  let latestAddress: string | null = null
  let latestIndex: bigint | null = null
  let nextLogical = logicalStart

  for (const slice of slices) {
    const sliceLen = Number(slice.endIndex - slice.startIndex)
    const res = stepSlice(slice.startIndex, slice.endIndex, sliceLen, onMatch)
    stepsDone += res.stepsDone
    skippedCount += res.skippedCount
    if (res.latestAddress !== null) {
      latestAddress = res.latestAddress
      latestIndex = res.latestIndex
    }
    const consumed = res.nextOffset - slice.startIndex
    nextLogical = slice.logicalStart + consumed
    if (res.stoppedOnTarget) {
      return { nextOffset: nextLogical, stepsDone, skippedCount, stoppedOnTarget: true, latestAddress, latestIndex }
    }
  }

  return { nextOffset: nextLogical, stepsDone, skippedCount, stoppedOnTarget: false, latestAddress, latestIndex }
}
