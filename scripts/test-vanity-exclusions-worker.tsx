// scripts/test-vanity-exclusions-worker.tsx — Verify digest fast-path exclusion matcher, worker stepper integration, verifyAndFormatMatch guard, and UI panel
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { privateKeyToAddress } from 'viem/accounts'
import { createVanityStepper, verifyAndFormatMatch, type ActiveWorkerPattern } from '../lib/vanity'
import { isDigestExcluded } from '../lib/vanity-exclusion-digest'
import { compileVanityExclusions, isAddressExcluded } from '../lib/vanity-exclusions'
import { setupHappyDomEnv, triggerReactInputChange } from './test-dom-env'

const makeDigestFromBody = (body40: string): Uint8Array => {
  const bytes = new Uint8Array(32)
  for (let i = 0; i < 20; i += 1) {
    bytes[12 + i] = Number.parseInt(body40.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

const run = async (): Promise<void> => {
  // 1. Inactive fast-path
  const empty = compileVanityExclusions()
  const sampleDigest = makeDigestFromBody('deadbeef00112233445566778899aabbccddeeff')
  assert.equal(isDigestExcluded(sampleDigest, empty), false)
  assert.equal(isAddressExcluded('0xdeadbeef00112233445566778899aabbccddeeff', empty), false)

  // 2. Digest parity across prefix, suffix, contains, and maxRepeat
  const cases = [
    { body: 'dead0123456789abcdef0123456789abcdef0123', cfg: { rules: [{ kind: 'prefix' as const, value: 'dead' }] }, expect: true },
    { body: '1234567890abcdef0123456789abcdef0123cafe', cfg: { rules: [{ kind: 'suffix' as const, value: 'cafe' }] }, expect: true },
    { body: '1234567890abcdef0123beef456789abcdef0123', cfg: { rules: [{ kind: 'contains' as const, value: 'beef' }] }, expect: true },
    { body: '1234567890aaaa12345678901234567890123456', cfg: { maxRepeat: 3 }, expect: true },
    { body: '1234567890aaa123456789012345678901234567', cfg: { maxRepeat: 3 }, expect: false },
  ]
  for (const c of cases) {
    const comp = compileVanityExclusions(c.cfg)
    assert.equal(isDigestExcluded(makeDigestFromBody(c.body), comp), c.expect)
    assert.equal(isDigestExcluded(makeDigestFromBody(c.body), comp), isAddressExcluded(`0x${c.body}`, comp))
  }
  console.log('PASS digest fast-path parity: prefix, suffix, contains, maxRepeat match isAddressExcluded')

  // 3. Stepper skips excluded match; verifyAndFormatMatch rejects excluded address
  const privKey = '0x0000000000000000000000000000000000000000000000000000000000000001' as const
  const addr = privateKeyToAddress(privKey)
  const firstNibble = addr.slice(2, 3).toLowerCase()
  const pat: ActiveWorkerPattern = {
    id: 'p1', mode: 'prefix', label: firstNibble, cleanPrefix: firstNibble, cleanSuffix: '', length: 1, freeChars: false, caseSensitive: false,
  }
  const exclSamePrefix = compileVanityExclusions({ rules: [{ kind: 'prefix', value: firstNibble }] })

  assert.throws(
    () => verifyAndFormatMatch(privKey, addr, [pat], exclSamePrefix),
    /exclusion rule/i,
    'verifyAndFormatMatch must throw on excluded match',
  )

  const stepperExcluded = createVanityStepper(undefined, BigInt(1))
  const resExcl = stepperExcluded.stepBatch([pat], 1, exclSamePrefix)
  assert.equal(resExcl.matches.length, 0, 'Stepper must skip match rejected by active exclusions')

  const stepperAllowed = createVanityStepper(undefined, BigInt(1))
  const resAllow = stepperAllowed.stepBatch([pat], 1, empty)
  assert.equal(resAllow.matches.length, 1, 'Stepper must match normally when exclusions are inactive')
  assert.equal(resAllow.matches[0].address.toLowerCase(), addr.toLowerCase())
  console.log('PASS stepper & verifyAndFormatMatch: excluded skipped/rejected, inactive matches normally')

  // 4. UI component render, add, validate, remove
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const dom = setupHappyDomEnv({ width: 1024, height: 900 })
  const [{ createRoot }, { VanityExclusionsPanel }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/vanity-exclusions-panel'),
  ])
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    await act(async () => { root.render(<VanityExclusionsPanel />) })
    const input = host.querySelector('input[aria-label="Exclusion hex pattern"]') as HTMLInputElement
    const addBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Add') as HTMLButtonElement
    await act(async () => { triggerReactInputChange(input, 'zzzz') })
    await act(async () => { addBtn.click() })
    assert.ok(host.querySelector('[role="alert"]')?.textContent?.includes('non-hex'), 'Invalid hex must show sanitized error')

    await act(async () => { triggerReactInputChange(input, 'DEAD') })
    await act(async () => { addBtn.click() })
    assert.ok(host.textContent?.includes('1 active'), 'Adding valid rule updates active count')
    assert.ok(host.textContent?.includes('dead'), 'Hex pattern normalized to lowercase')
    assert.ok(window.localStorage.getItem('ledgerly.vanity.exclusions.v1')?.includes('dead'), 'Rule persisted to localStorage')

    const rmBtn = host.querySelector('button[aria-label="Remove contains dead"]') as HTMLButtonElement
    assert.ok(rmBtn)
    await act(async () => { rmBtn.click() })
    assert.ok(host.textContent?.includes('0 active'), 'Removing rule resets active count')
    console.log('PASS VanityExclusionsPanel UI: validation, lowercase add, localStorage persist, remove')
  } finally {
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
  console.log('\nALL VANITY EXCLUSIONS WORKER & UI TESTS PASSED')
}

void run()
