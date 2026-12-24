// scripts/test-vanity-exclusions.ts — Unit tests for vanity exclusion rule validation, matching edge cases, and fast-path behavior
import assert from 'node:assert/strict'
import {
  compileVanityExclusions,
  isAddressExcluded,
  MAX_VANITY_EXCLUSION_RULES,
  validateVanityExclusions,
  type VanityExclusionRule,
} from '@/lib/vanity-exclusions'

const ADDR_SAMPLE = '0xDeAd00001234567890abcdef1234567890bEeF99'
const ADDR_CLEAN = '0x0123456789abcdef0123456789abcdef01234567'

const runValidationTests = (): void => {
  const emptyRes = validateVanityExclusions(undefined)
  assert.equal(emptyRes.valid, true)
  assert.equal(emptyRes.rules.length, 0)
  assert.equal(emptyRes.maxRepeat, null)
  assert.equal(emptyRes.errors.length, 0)

  const normRes = validateVanityExclusions({
    rules: [
      { id: 'r1', kind: 'prefix', value: ' 0xDeAd ' },
      { id: 'r2', kind: 'prefix', value: 'dead' },
      { id: 'r3', kind: 'suffix', value: 'BEEF99' },
      { id: 'r4', kind: 'contains', value: '0000' },
      { id: 'r5', kind: 'contains', value: 'not-hex-ignored', disabled: true },
    ],
    maxRepeat: 3,
  })
  assert.equal(normRes.valid, true)
  assert.equal(normRes.rules.length, 3, 'Duplicate prefix must deduplicate and disabled rule must be skipped')
  assert.equal(normRes.rules[0].value, 'dead')
  assert.equal(normRes.rules[1].value, 'beef99')
  assert.equal(normRes.rules[2].value, '0000')
  assert.equal(normRes.maxRepeat, 3)

  const emptyRuleRes = validateVanityExclusions({ rules: [{ kind: 'prefix', value: '0x   ' }] })
  assert.equal(emptyRuleRes.valid, false)
  assert.ok(emptyRuleRes.errors[0].includes('at least 1 hex character'))

  const fakePhrase = 'abandon ability able about above absent absorb abstract absurd abuse access accident'
  const nonHexRes = validateVanityExclusions({ rules: [{ kind: 'contains', value: fakePhrase }] })
  assert.equal(nonHexRes.valid, false)
  assert.ok(!nonHexRes.errors.join(' ').includes('abandon'), 'Validation errors must never echo raw non-hex input')

  const fakeLongHex = 'a'.repeat(64)
  const tooLongRes = validateVanityExclusions({ rules: [{ kind: 'prefix', value: fakeLongHex }] })
  assert.equal(tooLongRes.valid, false)
  assert.ok(!tooLongRes.errors.join(' ').includes(fakeLongHex), 'Validation errors must never echo long hex inputs')
  assert.ok(tooLongRes.errors[0].includes('maximum of 40'))

  const fakeWif = '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ'
  const wifRes = validateVanityExclusions({ rules: [{ kind: 'suffix', value: fakeWif }] })
  assert.equal(wifRes.valid, false)
  assert.ok(!wifRes.errors.join(' ').includes(fakeWif), 'Validation errors must never echo WIF-like input')

  const maxRules: VanityExclusionRule[] = Array.from({ length: MAX_VANITY_EXCLUSION_RULES }, (_, i) => ({
    kind: 'contains',
    value: i.toString(16).padStart(4, '0'),
  }))
  assert.equal(validateVanityExclusions({ rules: maxRules }).valid, true, 'Exactly 500 rules must be allowed')

  const overMaxRules: VanityExclusionRule[] = [...maxRules, { kind: 'prefix', value: 'ff' }]
  const overRes = validateVanityExclusions({ rules: overMaxRules })
  assert.equal(overRes.valid, false, '501 rules must be rejected')
  assert.ok(overRes.errors[0].includes(String(MAX_VANITY_EXCLUSION_RULES)))

  const badRepeats: number[] = [0, -2, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 41]
  for (const bad of badRepeats) {
    const r = validateVanityExclusions({ maxRepeat: bad })
    assert.equal(r.valid, false, `maxRepeat=${String(bad)} must be rejected`)
  }
  assert.equal(validateVanityExclusions({ maxRepeat: 1 }).valid, true)
  assert.equal(validateVanityExclusions({ maxRepeat: 40 }).valid, true)

  const badKindInput: unknown = { rules: [{ kind: 'mirror', value: 'aa' }] }
  const isConfigLike = (v: unknown): v is Parameters<typeof validateVanityExclusions>[0] =>
    typeof v === 'object' && v !== null
  assert.ok(isConfigLike(badKindInput))
  const badKindRes = validateVanityExclusions(badKindInput)
  assert.equal(badKindRes.valid, false)
  assert.ok(badKindRes.errors[0].includes('invalid kind'))

  assert.throws(() => compileVanityExclusions({ maxRepeat: 0 }), /maxRepeat/)
  console.log('PASS validation: normalization, dedupe, 500 cap, maxRepeat bounds, invalid kind & no-leak errors')
}

const runMatchingTests = (): void => {
  const prefixOnly = compileVanityExclusions({ rules: [{ kind: 'prefix', value: 'DEAD' }] })
  assert.equal(isAddressExcluded(ADDR_SAMPLE, prefixOnly), true)
  assert.equal(isAddressExcluded(ADDR_SAMPLE.slice(2), prefixOnly), true)
  assert.equal(isAddressExcluded('0x00dead0000000000000000000000000000000000', prefixOnly), false)

  const suffixOnly = compileVanityExclusions({ rules: [{ kind: 'suffix', value: '0xBeEf99' }] })
  assert.equal(isAddressExcluded(ADDR_SAMPLE, suffixOnly), true)
  assert.equal(isAddressExcluded('0xbeef990000000000000000000000000000000000', suffixOnly), false)

  const containsOnly = compileVanityExclusions({ rules: [{ kind: 'contains', value: '567890A' }] })
  assert.equal(isAddressExcluded(ADDR_SAMPLE, containsOnly), true)
  assert.equal(isAddressExcluded(ADDR_CLEAN, containsOnly), false)
  assert.equal(isAddressExcluded('0xabcdef0123456789abcdef0123456789abcdef01', compileVanityExclusions({ rules: [{ kind: 'contains', value: '0xABCD' }] })), true)
  assert.equal(isAddressExcluded('0x000000000000000000000000000000000000abcd', compileVanityExclusions({ rules: [{ kind: 'contains', value: 'abcd' }] })), true)

  const repeat3 = compileVanityExclusions({ maxRepeat: 3 })
  assert.equal(isAddressExcluded('0xaaabbbcccdddeeefff0001112223334445556667', repeat3), false)
  assert.equal(isAddressExcluded('0x1234aAaA567890abcdef1234567890abcdef1234', repeat3), true)
  assert.equal(isAddressExcluded(ADDR_SAMPLE, repeat3), true, '0000 run exceeds maxRepeat=3')

  const repeat1 = compileVanityExclusions({ maxRepeat: 1 })
  assert.equal(isAddressExcluded('0xabababababababababababababababababababab', repeat1), false)
  assert.equal(isAddressExcluded('0xab00abababababababababababababababababab', repeat1), true)

  const repeat40 = compileVanityExclusions({ maxRepeat: 40 })
  assert.equal(isAddressExcluded('0x' + 'a'.repeat(40), repeat40), false)

  const disabledOnly = compileVanityExclusions({
    rules: [{ kind: 'prefix', value: 'dead', disabled: true }],
  })
  assert.equal(disabledOnly.active, false)
  assert.equal(isAddressExcluded(ADDR_SAMPLE, disabledOnly), false)

  assert.equal(isAddressExcluded('', prefixOnly), false)
  assert.equal(isAddressExcluded('   ', prefixOnly), false)
  console.log('PASS matching: prefix, suffix, contains, case-insensitive maxRepeat, disabled rules, empty input')
}

const runFastPathTests = (): void => {
  const cases = [
    compileVanityExclusions(undefined),
    compileVanityExclusions(null),
    compileVanityExclusions({}),
    compileVanityExclusions({ rules: [], maxRepeat: null }),
    compileVanityExclusions({ rules: [{ kind: 'contains', value: '0000', disabled: true }] }),
  ]

  for (const compiled of cases) {
    assert.equal(compiled.active, false)
    assert.equal(compiled.ruleCount, 0)
    assert.equal(compiled.maxRepeat, null)
    assert.equal(isAddressExcluded(ADDR_SAMPLE, compiled), false)
    assert.equal(compiled.matches(ADDR_SAMPLE), false)
    assert.equal(isAddressExcluded('not-even-an-address', compiled), false)
  }

  assert.equal(cases[0], cases[1])
  assert.equal(cases[1], cases[2])

  for (let i = 0; i < 10_000; i += 1) {
    assert.equal(isAddressExcluded(ADDR_SAMPLE, cases[0]), false)
  }
  console.log('PASS fast-path: inactive configs share empty matcher and return false immediately')
}

runValidationTests()
runMatchingTests()
runFastPathTests()
console.log('\nALL VANITY EXCLUSION TESTS PASSED')
