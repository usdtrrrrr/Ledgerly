// lib/partial-key-recovery/worker-runner.ts — Core batched-affine worker search loop for tests and fallback execution
import { createTemplateBatchStepper } from './batch-stepper'
import { stepLogicalSlice } from './step-logical'
import { indexToFillIn } from '../../enumerator'
import { parseKeyTemplate } from '../../key-template'
import { normalizeStartOffset } from '../../sharding'
import { normalizeTargetAddressInput } from '../../target-normalizer'
import type {
  PartialKeyRecoveryLogSample,
  PartialKeyRecoveryWorkerMessage,
  PartialKeyRecoveryWorkerStartPayload,
} from '../../worker-types'

const BATCH_SIZE = 2048
const PROGRESS_CADENCE_MS = 250

export const runPartialKeyRecoverySearch = (
  payload: PartialKeyRecoveryWorkerStartPayload,
  postMessageFn: (msg: PartialKeyRecoveryWorkerMessage) => void,
): void => {
  const parsed = parseKeyTemplate(payload.template, payload.granularity)
  if (!parsed.isValid) {
    postMessageFn({ type: 'error', message: parsed.error ?? 'Invalid template' })
    return
  }

  const { shard, startOffset, targetAddress, matchAddresses, maxRepeat, wrapStartOffset } = payload
  const addrCheck = normalizeTargetAddressInput(targetAddress ?? '')
  if (!addrCheck.isValid) {
    postMessageFn({ type: 'error', message: addrCheck.error ?? 'Invalid target address' })
    return
  }
  const normalizedTarget = addrCheck.kind === 'address' ? addrCheck.normalized : undefined
  const stepper = createTemplateBatchStepper(parsed, normalizedTarget, matchAddresses, maxRepeat)
  const shift = normalizeStartOffset(wrapStartOffset, parsed.totalCombinations)

  let currentOffset = startOffset >= shard.startIndex && startOffset <= shard.endIndex ? startOffset : shard.startIndex
  let testedCount = 0
  let skippedCount = 0
  const startTime = Date.now()
  let lastProgressTime = startTime
  let latestSample: PartialKeyRecoveryLogSample | null = null

  const reportProgress = (): void => {
    const now = Date.now()
    const elapsedMs = Math.max(1, now - startTime)
    const ratePerSec = Math.round((testedCount * 1000) / elapsedMs)
    const sampleToSend = latestSample
    latestSample = null
    postMessageFn({
      type: 'progress',
      shardIndex: shard.shardIndex,
      testedCount,
      currentOffset: currentOffset.toString(),
      elapsedMs,
      ratePerSec,
      ...(skippedCount > 0 ? { skippedCount } : {}),
      ...(sampleToSend ? { latestSample: sampleToSend } : {}),
    })
    lastProgressTime = now
  }

  while (currentOffset < shard.endIndex) {
    let emittedStopMatch = false
    const res = stepLogicalSlice(stepper.stepSlice, currentOffset, shard.endIndex, BATCH_SIZE, shift, parsed.totalCombinations, (hit) => {
      testedCount += 1
      emittedStopMatch = Boolean(normalizedTarget)
      postMessageFn({
        type: 'match',
        shardIndex: shard.shardIndex,
        foundKey: hit.privateKey,
        derivedAddress: hit.address,
        index: hit.index.toString(),
        testedCount,
      })
    })

    const uncounted = res.stepsDone + res.skippedCount - (emittedStopMatch ? 1 : 0)
    if (res.skippedCount > 0) skippedCount += res.skippedCount
    if (uncounted > 0) testedCount += uncounted
    currentOffset = res.nextOffset
    if (res.latestAddress && res.latestIndex !== null) {
      latestSample = {
        address: res.latestAddress,
        offset: res.latestIndex.toString(),
        timeMs: Date.now(),
        fillIn: indexToFillIn(res.latestIndex, parsed.slots),
      }
    }

    if (res.stoppedOnTarget) {
      reportProgress()
      postMessageFn({
        type: 'finished',
        shardIndex: shard.shardIndex,
        testedCount,
        finalOffset: currentOffset.toString(),
        found: true,
      })
      return
    }

    if (Date.now() - lastProgressTime >= PROGRESS_CADENCE_MS) {
      reportProgress()
    }
  }

  reportProgress()
  postMessageFn({
    type: 'finished',
    shardIndex: shard.shardIndex,
    testedCount,
    finalOffset: currentOffset.toString(),
    found: false,
  })
}
