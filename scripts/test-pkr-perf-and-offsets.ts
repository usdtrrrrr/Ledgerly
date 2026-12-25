// scripts/test-pkr-perf-and-offsets.ts — Equivalence tests at first, middle, and last shard offsets plus Resume and stage benchmark
import assert from 'node:assert/strict'
import { privateKeyToAddress } from 'viem/accounts'
import {
  createRecoveryShards,
  indexToPrivateKey,
  parseKeyTemplate,
  runPartialKeyRecoverySearch,
  type KeyGranularity,
} from '../lib/partial-key-recovery'
import { createTemplateBatchStepper } from '../lib/partial-key-recovery/engines/linear/batch-stepper'
import { runStageBenchmarkSync } from '../lib/vanity-stage-bench'

const ZERO = BigInt(0)
const ONE = BigInt(1)
const TWO = BigInt(2)

const toHexKey = (raw: string): `0x${string}` =>
  raw.startsWith('0x') ? `0x${raw.slice(2)}` : `0x${raw}`

const testOffsetMatch = async (
  label: string,
  template: string,
  granularity: KeyGranularity,
  shardCount: number,
  targetIndex: bigint,
): Promise<void> => {
  const parsed = parseKeyTemplate(template, granularity)
  assert.equal(parsed.isValid, true, `${label}: invalid template`)
  const expectedRaw = indexToPrivateKey(targetIndex, parsed)
  const expectedAddr = privateKeyToAddress(toHexKey(expectedRaw)).toLowerCase()
  const shards = createRecoveryShards(parsed.totalCombinations, shardCount)

  let matchedKey = ''
  let matchedAddr = ''
  let matchedIndex = ''
  let completedShards = 0

  await new Promise<void>((resolve) => {
    for (const shard of shards) {
      runPartialKeyRecoverySearch(
        { template, granularity, shard, startOffset: shard.startIndex, targetAddress: expectedAddr },
        (msg) => {
          if (msg.type === 'match') {
            matchedKey = msg.foundKey
            matchedAddr = msg.derivedAddress
            matchedIndex = msg.index
          } else if (msg.type === 'finished') {
            completedShards += 1
            if (completedShards === shards.length || (matchedKey && shard.startIndex <= targetIndex && targetIndex < shard.endIndex)) {
              resolve()
            }
          }
        },
      )
    }
  })

  assert.equal(matchedKey, expectedRaw, `${label}: wrong key at index ${targetIndex}`)
  assert.equal(matchedAddr, expectedAddr, `${label}: wrong address at index ${targetIndex}`)
  assert.equal(matchedIndex, targetIndex.toString(), `${label}: wrong index matched`)
}

const testResumeMidShard = (
  label: string,
  template: string,
  granularity: KeyGranularity,
  targetIndex: bigint,
  pauseAfterSteps: number,
): void => {
  const parsed = parseKeyTemplate(template, granularity)
  const expectedRaw = indexToPrivateKey(targetIndex, parsed)
  const expectedAddr = privateKeyToAddress(toHexKey(expectedRaw)).toLowerCase()
  const stepper1 = createTemplateBatchStepper(parsed, expectedAddr)
  const slice1 = stepper1.stepSlice(ZERO, parsed.totalCombinations, pauseAfterSteps, () => {
    assert.fail(`${label}: unexpected early match during paused slice`)
  })
  assert.equal(slice1.stoppedOnTarget, false)
  assert.equal(slice1.nextOffset, BigInt(pauseAfterSteps))

  const stepper2 = createTemplateBatchStepper(parsed, expectedAddr)
  let foundKey = ''
  let foundIdx = ''
  const slice2 = stepper2.stepSlice(slice1.nextOffset, parsed.totalCombinations, 65536, (hit) => {
    foundKey = hit.privateKey
    foundIdx = hit.index.toString()
  })
  assert.equal(slice2.stoppedOnTarget, true, `${label}: resumed stepper failed to hit target`)
  assert.equal(foundKey, expectedRaw)
  assert.equal(foundIdx, targetIndex.toString())
  assert.equal(slice2.nextOffset, targetIndex + ONE)
}

const run = async (): Promise<void> => {
  const contigTpl = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'
  const contigMax = BigInt(65536)
  await testOffsetMatch('contig-first', contigTpl, 'nibble', 5, ZERO)
  await testOffsetMatch('contig-middle-unaligned', contigTpl, 'nibble', 5, contigMax / TWO + BigInt(77))
  await testOffsetMatch('contig-last', contigTpl, 'nibble', 5, contigMax - ONE)
  console.log('PASS case 1: Contiguous nibble first, middle, and last shard offsets matched identically')

  const scatteredTpl = '0_23456789abcdef01?3456789abcdef012345?789abcdef0123456789a_cdef'
  const scatteredShards = createRecoveryShards(contigMax, 5)
  const midShard = scatteredShards[2]
  await testOffsetMatch('scattered-first', scatteredTpl, 'nibble', 5, ZERO)
  await testOffsetMatch('scattered-shard2-first', scatteredTpl, 'nibble', 5, midShard.startIndex)
  await testOffsetMatch('scattered-shard2-middle', scatteredTpl, 'nibble', 5, midShard.startIndex + midShard.totalKeys / TWO)
  await testOffsetMatch('scattered-shard2-last', scatteredTpl, 'nibble', 5, midShard.endIndex - ONE)
  await testOffsetMatch('scattered-last', scatteredTpl, 'nibble', 5, contigMax - ONE)
  console.log('PASS case 2: Scattered nibble first, unaligned shard boundary, middle, and last offsets matched identically')

  const byteTpl = '0123456789abcdef01??456789abcdef0123456789abcdef0123456789ab??ef'
  await testOffsetMatch('byte-first', byteTpl, 'byte', 3, ZERO)
  await testOffsetMatch('byte-middle', byteTpl, 'byte', 3, BigInt(32771))
  await testOffsetMatch('byte-last', byteTpl, 'byte', 3, contigMax - ONE)
  console.log('PASS case 3: Byte granularity first, middle, and last offsets matched identically')

  const singleNibbleTpl = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcde_'
  await testOffsetMatch('single-nibble-first', singleNibbleTpl, 'nibble', 1, ZERO)
  await testOffsetMatch('single-nibble-last', singleNibbleTpl, 'nibble', 1, BigInt(15))
  const zeroScalarTpl = '000000000000000000000000000000000000000000000000000000000000_00_'
  const zeroParsed = parseKeyTemplate(zeroScalarTpl, 'nibble')
  assert.equal(zeroParsed.isValid, true)
  const hit1Addr = privateKeyToAddress(toHexKey(indexToPrivateKey(ONE, zeroParsed))).toLowerCase()
  const hit200Addr = privateKeyToAddress(toHexKey(indexToPrivateKey(BigInt(200), zeroParsed))).toLowerCase()
  const zeroStepper = createTemplateBatchStepper(zeroParsed, hit1Addr)
  const zRes1 = zeroStepper.stepSlice(ZERO, BigInt(256), 256, () => {})
  assert.equal(zRes1.stoppedOnTarget, true)
  assert.equal(zRes1.nextOffset, TWO)
  const zeroStepper2 = createTemplateBatchStepper(zeroParsed, hit200Addr)
  const zRes2 = zeroStepper2.stepSlice(ZERO, BigInt(256), 256, () => {})
  assert.equal(zRes2.stoppedOnTarget, true)
  assert.equal(zRes2.nextOffset, BigInt(201))
  console.log('PASS case 4: Single-nibble fallback & scalar=0 boundary skip verified')

  testResumeMidShard('resume-contig', contigTpl, 'nibble', BigInt(52719), 333)
  testResumeMidShard('resume-scattered', scatteredTpl, 'nibble', BigInt(40111), 333)
  testResumeMidShard('resume-byte', byteTpl, 'byte', BigInt(50089), 519)
  console.log('PASS case 5: Mid-block pause & Resume from unaligned checkpoints matched identically')

  const vanity = runStageBenchmarkSync(1500)
  console.log(`BENCH vanity_raw_batched_affine: ${vanity.attemptsPerSecond} addr/s`)
  for (const [name, tpl] of [
    ['pkr_contiguous_5_nibble', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789a_____'],
    ['pkr_scattered_5_nibble', '0_23456789abcdef01_3456789abcdef0123_56789abcdef012345678_9abc_f'],
  ] as const) {
    const p = parseKeyTemplate(tpl, 'nibble')
    const st = createTemplateBatchStepper(p, '0xdead00000000000000000000000000000000beef')
    let off = ZERO
    let steps = 0
    const t0 = performance.now()
    while (performance.now() - t0 < 1500) {
      if (off >= p.totalCombinations) off = ZERO
      const r = st.stepSlice(off, p.totalCombinations, 4096, () => {})
      steps += r.stepsDone
      off = r.nextOffset
    }
    const dur = performance.now() - t0
    console.log(`BENCH ${name}: ${Math.round((steps * 1000) / dur)} keys/s`)
  }
}

void run()
