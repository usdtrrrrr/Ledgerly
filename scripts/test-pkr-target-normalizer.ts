// scripts/test-pkr-target-normalizer.ts — Verify shared target/pubkey/TX normalizer and prefix/case-insensitive history grouping
import assert from 'node:assert/strict'
import {
  buildRecoveryHistoryRecord,
  canonicalTargetKey,
  computeTemplateSignature,
  detectAndNormalizePubKeyOrTx,
  filterRecoveryHistory,
  groupRecoveryHistory,
  normalizePublicKeyInput,
  normalizeTargetAddressInput,
  normalizeTxHashInput,
  parseKeyTemplate,
  runPartialKeyRecoverySearch,
  sanitizeRecoveryHistoryRecord,
  selectRecoveryEngine,
  validateRecoveryTargetFields,
} from '../lib/partial-key-recovery'

const ADDR_BARE = 'aBcDeF0123456789AbCdEf0123456789aBcDeF01'
const PUB_COMP = '02' + '1a'.repeat(32)
const PUB_COMP_03 = '03' + '2B'.repeat(32)
const PUB_UNCOMP = '04' + '3c'.repeat(64)
const TX_BARE = '9f'.repeat(32)

// Address normalization
const a1 = normalizeTargetAddressInput(`  0x${ADDR_BARE}  `)
const a2 = normalizeTargetAddressInput(`  ${ADDR_BARE.toLowerCase()}  `)
const a3 = normalizeTargetAddressInput(`  0X${ADDR_BARE.toUpperCase()} `)
assert.equal(a1.kind, 'address')
assert.equal(a1.normalized, `0x${ADDR_BARE.toLowerCase()}`)
assert.equal(a2.normalized, a1.normalized)
assert.equal(a3.normalized, a1.normalized)
assert.equal(normalizeTargetAddressInput('').kind, 'empty')
assert.equal(normalizeTargetAddressInput('0x1234').kind, 'invalid')
assert.equal(normalizeTargetAddressInput('0x' + 'g'.repeat(40)).kind, 'invalid')
console.log('PASS address: 0x / no-0x / uppercase / surrounding spaces / empty / invalid')

// Public key normalization
const p1 = normalizePublicKeyInput(`  ${PUB_COMP} `)
const p2 = normalizePublicKeyInput(` 0x${PUB_COMP_03} `)
const p3 = normalizePublicKeyInput(`  ${PUB_UNCOMP.toUpperCase()} `)
assert.equal(p1.kind, 'public-key')
assert.equal(p1.label, 'Public Key (compressed)')
assert.equal(p1.normalized, `0x${PUB_COMP.toLowerCase()}`)
assert.equal(p2.normalized, `0x${PUB_COMP_03.toLowerCase()}`)
assert.equal(p3.label, 'Public Key (uncompressed)')
assert.equal(p3.normalized, `0x${PUB_UNCOMP.toLowerCase()}`)
assert.equal(normalizePublicKeyInput('05' + 'aa'.repeat(32)).kind, 'invalid')
assert.equal(normalizePublicKeyInput('04' + 'aa'.repeat(32)).kind, 'invalid')
console.log('PASS pubkey: compressed 02/03, uncompressed 04, 0x/no-0x, spaces, invalid')

// TX hash normalization
const t1 = normalizeTxHashInput(`  ${TX_BARE} `)
const t2 = normalizeTxHashInput(` 0x${TX_BARE.toUpperCase()}  `)
assert.equal(t1.kind, 'tx-hash')
assert.equal(t1.normalized, `0x${TX_BARE}`)
assert.equal(t2.normalized, t1.normalized)
assert.equal(normalizeTxHashInput('0x' + 'aa'.repeat(31)).kind, 'invalid')
console.log('PASS tx-hash: 0x/no-0x, uppercase, spaces, invalid')

// Auto-detector & field validator & engine selector
assert.equal(detectAndNormalizePubKeyOrTx(` ${TX_BARE} `).kind, 'tx-hash')
assert.equal(detectAndNormalizePubKeyOrTx(` 0x${PUB_COMP} `).label, 'Public Key (compressed)')
assert.equal(detectAndNormalizePubKeyOrTx(` ${PUB_UNCOMP} `).label, 'Public Key (uncompressed)')
const badAuto = detectAndNormalizePubKeyOrTx('not-hex-at-all')
assert.equal(badAuto.kind, 'invalid')
assert.ok(badAuto.error && badAuto.error.length > 0)
assert.equal(detectAndNormalizePubKeyOrTx('0x123456').kind, 'invalid')
assert.equal(validateRecoveryTargetFields({ targetAddress: ` ${ADDR_BARE} ` }).ok, true)
assert.equal(validateRecoveryTargetFields({ targetAddress: '0x1234' }).ok, false)
assert.equal(validateRecoveryTargetFields({ targetPublicKey: '05' + 'aa'.repeat(32) }).ok, false)
assert.equal(validateRecoveryTargetFields({ targetTxHash: '0x1234' }).ok, false)

const parsed = parseKeyTemplate('0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____', 'nibble')
const sig = computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
assert.equal(selectRecoveryEngine({
  isContiguous: true, startCharOffset: 60, charLength: 4, totalCombinations: BigInt(65536),
  trailingKnownNibbles: 0, stride: BigInt(1), baseScalar: BigInt(1),
}, 'invalid-pubkey').mode, 'linear')
assert.equal(selectRecoveryEngine({
  isContiguous: true, startCharOffset: 60, charLength: 4, totalCombinations: BigInt(65536),
  trailingKnownNibbles: 0, stride: BigInt(1), baseScalar: BigInt(1),
}, `  ${PUB_COMP}  `).mode, 'bsgs')
console.log('PASS detector/validator/router: distinguishes tx-hash/pubkeys, rejects invalid targets cleanly')

// Worker rejects invalid targetAddress instead of silently ignoring
const workerMsgs: string[] = []
runPartialKeyRecoverySearch({
  template: parsed.normalizedTemplate, granularity: 'nibble',
  shard: { shardIndex: 0, totalShards: 1, startIndex: BigInt(0), endIndex: BigInt(16), totalKeys: BigInt(16) },
  startOffset: BigInt(0), targetAddress: '0x1234',
}, (m) => { if (m.type === 'error') workerMsgs.push(m.message) })
assert.equal(workerMsgs.length, 1)
assert.ok(workerMsgs[0].includes('40 hex characters'))
console.log('PASS worker: invalid targetAddress emits error instead of being silently ignored')

// History sanitization rejects invalid hex targets and normalizes valid unprefixed old targets
const sanitizedInvalid = sanitizeRecoveryHistoryRecord({
  id: 'run-bad', templateSignature: sig, granularity: 'nibble', engineMode: 'linear', status: 'stopped',
  workerCount: 1, totalCombinations: '65536', targetAddress: '0x1234',
})
assert.equal(sanitizedInvalid?.targetAddress, undefined)
const sanitizedOld = sanitizeRecoveryHistoryRecord({
  id: 'run-old', templateSignature: sig, granularity: 'nibble', engineMode: 'linear', status: 'stopped',
  workerCount: 1, totalCombinations: '65536', targetAddress: ADDR_BARE.toUpperCase(), targetTxHash: TX_BARE.toUpperCase(),
})
assert.equal(sanitizedOld?.targetAddress, `0x${ADDR_BARE.toLowerCase()}`)
assert.equal(sanitizedOld?.targetTxHash, `0x${TX_BARE}`)

// Canonical key + history grouping equivalence across old records (addresses, pubkeys, tx hashes)
assert.equal(canonicalTargetKey(`0X${ADDR_BARE}`), canonicalTargetKey(`  ${ADDR_BARE.toLowerCase()} `))
const mkRun = (id: string, target: { addr?: string; pub?: string; tx?: string }) => buildRecoveryHistoryRecord({
  id, createdAt: '2026-12-22T10:00:00.000Z', parsed, templateSignature: sig,
  engineMode: 'linear', status: 'stopped', workerCount: 1, shardOffsets: [BigInt(0)],
  testedCount: 0, elapsedMs: 100, matchCount: 0, targetAddress: target.addr, targetPublicKey: target.pub, targetTxHash: target.tx,
})
const groupedAddr = groupRecoveryHistory(
  [mkRun('r1', { addr: `0x${ADDR_BARE.toUpperCase()}` }), mkRun('r2', { addr: ADDR_BARE.toLowerCase() }), mkRun('r3', { addr: ` 0X${ADDR_BARE} ` })],
  [{ address: `0x${ADDR_BARE.toLowerCase()}`, label: 'Main Wallet' }],
)
assert.equal(groupedAddr.length, 1)
assert.equal(groupedAddr[0].runs.length, 3)
assert.equal(groupedAddr[0].walletLabel, 'Main Wallet')

const groupedMixedOld = groupRecoveryHistory([
  {
    ...mkRun('tx1', {}), targetTxHash: TX_BARE.toUpperCase(),
  },
  {
    ...mkRun('tx2', {}), targetTxHash: `0x${TX_BARE.toLowerCase()}`,
  },
  {
    ...mkRun('pk1', {}), targetPublicKey: PUB_COMP.toUpperCase(),
  },
  {
    ...mkRun('pk2', {}), targetPublicKey: ` 0X${PUB_COMP.toLowerCase()} `,
  },
], [])
assert.equal(groupedMixedOld.length, 2, 'Old TX-hash and pubkey records must each collapse to 1 group regardless of 0x/case/spaces')
assert.equal(filterRecoveryHistory(groupedMixedOld.flatMap((g) => g.runs), 'all', ` 0x${TX_BARE.slice(0, 8).toUpperCase()} `).length, 2)
console.log('PASS grouping & search: mixed 0x/no-0x/case records collapse properly for address, pubkey, and TX hash')

console.log('\nALL PKR TARGET NORMALIZER TESTS PASSED')
