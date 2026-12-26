// scripts/test-pkr-worker-sample-log.tsx — Verify blank-char-only sample log derives shown address (contiguous & scattered), diff highlight, copy/reveal, and memory-only
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React, { act } from 'react'
import { privateKeyToAddress } from 'viem/accounts'
import { setupHappyDomEnv } from './test-dom-env'

const CONTIGUOUS_TEMPLATE = '111111111111111111111111111111111111111111111111111111111111____'
const SCATTERED_TEMPLATE = '2222_2222222_22222222222222222222222222222222222222222222222__22'

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const dom = setupHappyDomEnv({ width: 390, height: 844 })
  const [
    { createRoot },
    pkr,
    { PartialKeyRecoveryWorkerCard },
    { PartialKeyRecoveryActivityLog },
  ] = await Promise.all([
    import('react-dom/client'),
    import('../lib/partial-key-recovery'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-worker-card'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-activity-log'),
  ])

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    const verifyTemplate = (label: string, template: string, expectedHeader: string, expectedBlankCount: number) => {
      const parsed = pkr.parseKeyTemplate(template, 'nibble')
      assert.equal(parsed.isValid, true)
      assert.equal(pkr.formatBlankPositionsHeader(parsed.slots), expectedHeader)

      const shard = pkr.createRecoveryShards(parsed.totalCombinations, 1)[0]
      let sample: { address: string; offset: string; timeMs: number; fillIn?: string } | null = null
      pkr.runPartialKeyRecoverySearch(
        { template: parsed.normalizedTemplate, granularity: 'nibble', shard, startOffset: BigInt(0) },
        (msg) => {
          if (msg.type === 'progress' && msg.latestSample) sample = msg.latestSample
        },
      )
      assert.ok(sample, `${label}: expected a sample`)
      const s: { address: string; offset: string; timeMs: number; fillIn?: string } = sample
      assert.ok(typeof s.fillIn === 'string' && s.fillIn.length === expectedBlankCount, `${label}: fillIn must contain only ${expectedBlankCount} blank chars`)
      const fullKey = pkr.materializePrivateKey(parsed.normalizedTemplate, parsed.slots, s.fillIn)
      const cleanHex = fullKey.startsWith('0x') ? fullKey.slice(2) : fullKey
      const derived = privateKeyToAddress(`0x${cleanHex}`).toLowerCase()
      assert.equal(derived, s.address.toLowerCase(), `${label}: template + shown chars must derive shown address`)
      console.log(`PASS ${label}: header="${expectedHeader}", fillIn="${s.fillIn}" (${s.fillIn.length} chars) -> ${s.address} at #${s.offset}`)
      return { parsed, sample: s }
    }

    const contig = verifyTemplate('contiguous', CONTIGUOUS_TEMPLATE, 'Blanks: pos 60–63', 4)
    const scat = verifyTemplate('scattered', SCATTERED_TEMPLATE, 'Blanks: pos 4, 12, 60–61', 4)

    // Verify diffFillInChars highlights only changed chars
    const diffs = pkr.diffFillInChars('1a3f', '1b3e')
    assert.deepEqual(diffs, [
      { char: '1', changed: false },
      { char: 'a', changed: true },
      { char: '3', changed: false },
      { char: 'f', changed: true },
    ])
    console.log('PASS diffFillInChars: highlights changed positions only')

    // Verify UI card: blank positions header, changed char highlights, full address on tap/copy, and 4Hz limit
    let copiedText = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (txt: string) => { copiedText = txt } },
    })

    const logState = pkr.createRecoveryLogState(
      pkr.createRecoveryShards(contig.parsed.totalCombinations, 1),
      contig.parsed.totalCombinations,
    )
    pkr.resetRecoveryLogForRun(
      logState,
      pkr.createRecoveryShards(contig.parsed.totalCombinations, 1),
      contig.parsed.totalCombinations,
      'linear',
      0,
      pkr.formatBlankPositionsHeader(contig.parsed.slots),
    )
    pkr.pushRecoveryShardProgress(
      logState, 0, 1, BigInt(1), 1000,
      { totalTested: 1, keysPerSec: 1000, elapsedMs: 100, etaSeconds: 10 },
      { address: contig.sample.address, offset: '0', timeMs: 1700000000000, fillIn: '0000' },
    )
    pkr.pushRecoveryShardProgress(
      logState, 0, 2, BigInt(2), 1000,
      { totalTested: 2, keysPerSec: 1000, elapsedMs: 200, etaSeconds: 10 },
      { address: scat.sample.address, offset: '1', timeMs: 1700000000250, fillIn: '00a1' },
    )
    assert.notEqual(pkr.flushRecoveryLogIfDue(logState, 100), null, 'First flush should emit immediately')
    assert.equal(pkr.flushRecoveryLogIfDue(logState, 200), null, 'Should throttle flush within 250ms (<4Hz limit)')
    assert.notEqual(pkr.flushRecoveryLogIfDue(logState, 360), null, 'Should flush after >=250ms (max 4 updates/s)')
    const snap = pkr.forceRecoveryLogSnapshot(logState, 1000)

    await act(async () => {
      root.render(
        <PartialKeyRecoveryActivityLog snapshot={snap} onTogglePauseLog={() => {}} onClearLog={() => {}} />,
      )
    })
    assert.ok(host.textContent?.includes('Blanks: pos 60–63'), 'ActivityLog header must list blank positions')

    // Verify diffAddressWithTarget (case-insensitive, excludes 0x, 3+ prefix/suffix strong runs)
    const sampleHex = scat.sample.address.slice(2)
    const craftedTarget = `0x${sampleHex.slice(0, 4).toUpperCase()}${'0'.repeat(33)}${sampleHex.slice(-3).toUpperCase()}`
    const addrDiff = pkr.diffAddressWithTarget(scat.sample.address, craftedTarget)
    assert.ok(addrDiff, 'Expected non-null address diff')
    assert.ok(addrDiff.prefixRunLen >= 4, 'Prefix run length must be >= 4 (case-insensitive)')
    assert.ok(addrDiff.suffixRunLen >= 3, 'Suffix run length must be >= 3 (case-insensitive)')
    assert.ok(addrDiff.matchCount >= 7)

    pkr.resetRecoveryLogForRun(
      logState,
      pkr.createRecoveryShards(contig.parsed.totalCombinations, 1),
      contig.parsed.totalCombinations,
      'linear',
      0,
      pkr.formatBlankPositionsHeader(contig.parsed.slots),
      craftedTarget,
    )
    pkr.pushRecoveryShardProgress(
      logState, 0, 1, BigInt(1), 1000,
      { totalTested: 1, keysPerSec: 1000, elapsedMs: 100, etaSeconds: 10 },
      { address: contig.sample.address, offset: '0', timeMs: 1700000000000, fillIn: '0000' },
    )
    pkr.pushRecoveryShardProgress(
      logState, 0, 2, BigInt(2), 1000,
      { totalTested: 2, keysPerSec: 1000, elapsedMs: 200, etaSeconds: 10 },
      { address: scat.sample.address, offset: '1', timeMs: 1700000000250, fillIn: '00a1' },
    )
    const snapTargeted = pkr.forceRecoveryLogSnapshot(logState, 1500)

    await act(async () => {
      root.render(
        <PartialKeyRecoveryWorkerCard
          worker={snapTargeted.workers[0]}
          blankPositionsLabel={snapTargeted.blankPositionsLabel}
          targetAddress={snapTargeted.targetAddress}
          isExpanded={true}
          onToggleExpand={() => {}}
        />,
      )
    })
    assert.ok(host.textContent?.includes('Blanks: pos 60–63'), 'Expanded header must list blank positions')
    const newestId = snapTargeted.workers[0].lastEvent?.id
    const newestRow = host.querySelector(`[data-sample-id="${newestId}"]`)
    assert.ok(newestRow, 'Newest row must render')
    const changedSpans = newestRow.querySelectorAll('[data-changed="true"]')
    assert.equal(changedSpans.length, 2, '00a1 vs 0000 must highlight 2 changed chars (a, 1)')
    assert.equal(Array.from(changedSpans).map((el) => el.textContent).join(''), 'a1')

    // Full address always visible without truncation
    assert.ok(newestRow.textContent?.includes(scat.sample.address), 'Full derived address must render directly in row')
    const strongSpans = newestRow.querySelectorAll('[data-strong-run="true"]')
    assert.ok(strongSpans.length >= 7, 'Prefix/suffix 3+ runs must render strong animated spans')
    assert.ok(strongSpans[0].className.includes('motion-safe:animate-pulse'), 'Strong run uses motion-safe animation')
    assert.ok(strongSpans[0].className.includes('motion-reduce:animate-none'), 'Strong run respects reduced motion')
    const badge = newestRow.querySelector('[data-match-count]')
    assert.ok(badge && badge.textContent?.includes(`${addrDiff.matchCount}/40 match`), 'Match count badge must render')

    const addrBtn = newestRow.querySelector('button[aria-label^="Copy full address"]')
    assert.ok(addrBtn instanceof HTMLButtonElement)
    await act(async () => { addrBtn.click() })
    assert.equal(copiedText, scat.sample.address, 'Tap/copy must copy full derived address')
    console.log(`PASS UI: full address, ${addrDiff.matchCount}/40 match badge, prefix=${addrDiff.prefixRunLen}/suffix=${addrDiff.suffixRunLen} strong animated runs, reduced-motion, 4Hz cap, and tap/copy verified`)

    // Verify memory-only: no persistence, sync, or console calls
    const checkedFiles = [
      'lib/partial-key-recovery/sample-format.ts',
      'lib/partial-key-recovery/worker-log.ts',
      'lib/partial-key-recovery/engines/linear/worker-runner.ts',
      'lib/partial-key-recovery/engines/linear/worker.ts',
      'components/vault/use-partial-key-recovery-log.ts',
      'components/vault/partial-key-recovery/partial-key-recovery-activity-log.tsx',
      'components/vault/partial-key-recovery/partial-key-recovery-sample-row.tsx',
      'components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx',
    ]
    for (const f of checkedFiles) {
      const content = readFileSync(f, 'utf8')
      assert.equal(/localStorage|sessionStorage|indexedDB|fetch\(|console\./.test(content), false, `${f} must be memory-only with zero console logs`)
    }
    console.log('PASS memory-only: zero localStorage/sessionStorage/indexedDB/fetch/console in sample log & worker pipeline')
    console.log('\nALL WORKER SAMPLE LOG TESTS PASSED')
  } finally {
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
