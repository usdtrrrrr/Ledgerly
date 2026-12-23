// scripts/test-pkr-target-normalizer.ts — Verify shared target/pubkey/TX normalizer and prefix/case-insensitive history grouping
import assert from 'node:assert/strict'
import {
  buildRecoveryHistoryRecord,
  canonicalTargetKey,
  detectAndNormalizePubKeyOrTx,
  groupRecoveryHistory,
  normalizePublicKeyInput,
  normalizeTargetAddressInput,
  normalizeTxHashInput,
  parseKeyTemplate,
  computeTemplateSignature,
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

// Auto-detector
assert.equal(detectAndNormalizePubKeyOrTx(` ${TX_BARE} `).kind, 'tx-hash')
assert.equal(detectAndNormalizePubKeyOrTx(` 0x${PUB_COMP} `).label, 'Public Key (compressed)')
assert.equal(detectAndNormalizePubKeyOrTx(` ${PUB_UNCOMP} `).label, 'Public Key (uncompressed)')
const badAuto = detectAndNormalizePubKeyOrTx('not-hex-at-all')
assert.equal(badAuto.kind, 'invalid')
assert.ok(badAuto.error && badAuto.error.length > 0)
assert.equal(detectAndNormalizePubKeyOrTx('0x123456').kind, 'invalid')
console.log('PASS auto-detect: distinguishes tx-hash, compressed pubkey, uncompressed pubkey, invalid')

// Canonical key + history grouping equivalence across old records
assert.equal(canonicalTargetKey(`0X${ADDR_BARE}`), canonicalTargetKey(`  ${ADDR_BARE.toLowerCase()} `))
const parsed = parseKeyTemplate('0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____', 'nibble')
const sig = computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
const mkRun = (id: string, addr: string) => buildRecoveryHistoryRecord({
  id, createdAt: '2026-12-22T10:00:00.000Z', parsed, templateSignature: sig,
  engineMode: 'linear', status: 'stopped', workerCount: 1, shardOffsets: [BigInt(0)],
  testedCount: 0, elapsedMs: 100, matchCount: 0, targetAddress: addr,
})
const grouped = groupRecoveryHistory(
  [mkRun('r1', `0x${ADDR_BARE.toUpperCase()}`), mkRun('r2', ADDR_BARE.toLowerCase()), mkRun('r3', ` 0X${ADDR_BARE} `)],
  [{ address: `0x${ADDR_BARE.toLowerCase()}`, label: 'Main Wallet' }],
)
assert.equal(grouped.length, 1)
assert.equal(grouped[0].runs.length, 3)
assert.equal(grouped[0].walletLabel, 'Main Wallet')
assert.equal(grouped[0].shortTarget, `0x${ADDR_BARE.toLowerCase().slice(0, 6)}…${ADDR_BARE.toLowerCase().slice(-6)}`)
console.log('PASS grouping: mixed 0x/no-0x/case records collapse into 1 group with wallet label')

console.log('\nALL PKR TARGET NORMALIZER TESTS PASSED')
