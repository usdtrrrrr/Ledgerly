// scripts/test-partial-key-recovery-history.tsx — Offline unit + DOM tests for Key Recovery history grouping, rendered row metrics, live/stale status, and sync sanitization
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv, triggerReactInputChange } from './test-dom-env'

const SAMPLE_TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const dom = setupHappyDomEnv({ width: 390, height: 844 })
  const [
    { createRoot },
    pkr,
    { PartialKeyRecoveryResumeStrip },
    { PartialKeyRecoveryHistoryPanel },
  ] = await Promise.all([
    import('react-dom/client'),
    import('../lib/partial-key-recovery'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-resume-strip'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-history-panel'),
  ])

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    // Case 1: Exact BigInt shard checkpointing and overall nextStartIndex
    const cp = pkr.computeShardCheckpoints(BigInt(1000), 4, [BigInt(250), BigInt(310), BigInt(500), BigInt(999)])
    assert.equal(cp.shardRanges.length, 4)
    assert.equal(cp.shardRanges[0].isComplete, true)
    assert.equal(cp.shardRanges[1].nextStartIndex, '310')
    assert.equal(cp.overallNextStartIndex, '310')
    assert.equal(cp.evaluatedCount, BigInt(250 + 60 + 0 + 249))
    console.log('PASS case 1: exact per-shard offsets and lowest unfinished nextStartIndex verified')

    // Case 2: Masked template preview never exposes known hex chars + forbidden fields stripped
    const parsed = pkr.parseKeyTemplate(SAMPLE_TEMPLATE, 'nibble')
    const preview = pkr.computeMaskedTemplatePreview(parsed)
    assert.equal(preview.includes('0123456789abcdef'), false)
    assert.ok(preview.includes('4 contiguous hex blanks at offset 60'))
    const sig = pkr.computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
    const dirty = {
      id: 'run-clean-1', templateSignature: sig, maskedPreview: preview, granularity: 'nibble',
      engineMode: 'linear', status: 'paused', workerCount: 4, totalCombinations: '65536',
      shardRanges: cp.shardRanges, testedCount: 559, elapsedMs: 1200, matchCount: 0,
      rawTemplate: SAMPLE_TEMPLATE, template: SAMPLE_TEMPLATE, privateKey: '0xdeadbeef',
      createdAt: '2026-12-18T10:00:00.000Z', updatedAt: '2026-12-18T10:01:00.000Z',
    }
    const sanitized = pkr.sanitizeRecoveryHistoryRecord(dirty, 'synced')
    assert.ok(sanitized)
    const remotePayload = pkr.toRemoteSyncPayload(sanitized)
    assert.equal('rawTemplate' in remotePayload, false)
    assert.equal('privateKey' in remotePayload, false)
    console.log('PASS case 2: masked preview and server history payload strip rawTemplate and privateKey')

    // Case 3: Legacy local template read & clear helper (opt-in toggle removed)
    window.localStorage.setItem(
      pkr.PKR_TEMPLATES_KEY,
      JSON.stringify({ [sig]: { rawTemplate: SAMPLE_TEMPLATE, savedAt: '2026-12-18T10:00:00.000Z' } }),
    )
    window.localStorage.setItem(pkr.PKR_SAVE_TEMPLATES_KEY, '1')
    const legacy = pkr.readLegacyLocalTemplates()
    assert.equal(legacy[sig]?.rawTemplate, SAMPLE_TEMPLATE)
    pkr.clearLegacyLocalTemplates()
    assert.equal(window.localStorage.getItem(pkr.PKR_TEMPLATES_KEY), null)
    assert.equal(window.localStorage.getItem(pkr.PKR_SAVE_TEMPLATES_KEY), null)
    console.log('PASS case 3: legacy local template keys read once and cleared completely')

    // Case 4: Merge precedence — furthest BigInt offset per shard wins
    const nowIso = '2026-12-22T12:00:00.000Z'
    const nowMs = Date.parse(nowIso)
    const recBase = pkr.buildRecoveryHistoryRecord({
      id: 'merge-1', createdAt: '2026-12-22T10:00:00.000Z', parsed, templateSignature: sig,
      engineMode: 'linear', status: 'paused', workerCount: 2,
      shardOffsets: [BigInt(100), BigInt(33000)], testedCount: 332, elapsedMs: 65_000, matchCount: 0,
      targetAddress: '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01',
    })
    const recServerStale = {
      ...recBase,
      shardRanges: pkr.computeShardCheckpoints(parsed.totalCombinations, 2, [BigInt(40), BigInt(32800)]).shardRanges,
      testedCount: 72,
      source: 'synced' as const,
      updatedAt: '2026-12-22T11:50:00.000Z',
    }
    const merged = pkr.mergeRecoveryHistory([recBase], [recServerStale])
    assert.equal(merged[0].shardRanges[0].currentOffset, '100')
    assert.equal(merged[0].shardRanges[1].currentOffset, '33000')
    console.log('PASS case 4: mergeRecoveryHistory preserves furthest valid BigInt offset per shard')

    // Case 5: Resume Strip wording updated for server-synced templates
    let clearedId = ''
    await act(async () => {
      root.render(
        <PartialKeyRecoveryResumeStrip
          record={recBase}
          awaitsTemplatePaste={true}
          templateSignatureMatches={false}
          disabled={false}
          onResumeNext={() => {}}
          onRestartZero={() => {}}
          onClearCheckpoint={(id) => { clearedId = id }}
        />,
      )
    })
    assert.ok(host.textContent?.includes('Next Start Index'))
    assert.ok(host.textContent?.includes('Template unavailable from server'))
    const clearBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Clear Checkpoint'))
    assert.ok(clearBtn instanceof HTMLButtonElement)
    await act(async () => { clearBtn.click() })
    assert.equal(clearedId, 'merge-1')
    console.log('PASS case 5: Resume Strip shows server template message and clear action')

    // Case 6: Grouped History Panel — wallet label header, no local checkbox, live/stale/active-elsewhere, rendered row metrics
    const runningHere = { ...recBase, id: 'run-live', status: 'running' as const, targetAddress: 'abcdef0123456789abcdef0123456789abcdef01', updatedAt: new Date(nowMs - 30_000).toISOString() }
    const runningElsewhere = { ...recBase, id: 'run-other', status: 'running' as const, targetAddress: '0xABCDEF0123456789ABCDEF0123456789ABCDEF01', updatedAt: new Date(nowMs - 60_000).toISOString(), updatedByDeviceId: 'dev-other-browser' }
    const runningStale = { ...recBase, id: 'run-stale', status: 'running' as const, targetAddress: '0xabcdef0123456789abcdef0123456789abcdef01', updatedAt: new Date(nowMs - 6 * 60_000).toISOString() }
    const kangarooRec = pkr.buildRecoveryHistoryRecord({
      id: 'k-1', createdAt: '2026-12-22T11:00:00.000Z', parsed, templateSignature: sig,
      engineMode: 'kangaroo', status: 'finished', workerCount: 3, shardOffsets: [],
      testedCount: 2560, elapsedMs: 9_000, matchCount: 1,
      targetPublicKey: '0x02' + 'ab'.repeat(32),
      kangarooMeta: { expectedSteps: 512, dpCount: 18, lastRatePerSec: 2800 },
    })
    let deletedId = ''
    await act(async () => {
      root.render(
        <PartialKeyRecoveryHistoryPanel
          history={[runningHere, runningElsewhere, runningStale, kangarooRec]}
          wallets={[{ address: '0xabcdef0123456789abcdef0123456789abcdef01', label: 'Treasury Vault' }]}
          liveRunId="run-live"
          nowMs={nowMs}
          syncState="offline"
          syncError="Not synced · offline"
          templateSyncFailed={true}
          isLoadingRemote={false}
          notice={null}
          disabled={false}
          onSyncNow={() => {}}
          onResumeRecord={() => {}}
          onLoadRerunRecord={() => {}}
          onDeleteRecord={(id) => { deletedId = id }}
        />,
      )
    })
    assert.equal(host.querySelector('input[type="checkbox"]'), null, 'Local template checkbox must be removed')
    assert.equal(host.textContent?.includes('Save template on this device'), false)
    assert.ok(host.textContent?.includes('Not synced · template upload failed'))
    const groups = host.querySelectorAll('[data-group-key]')
    assert.equal(groups.length, 2, 'Old records with mixed 0x/case must collapse into one group plus pubkey group')
    assert.ok(host.textContent?.includes('Treasury Vault'))
    assert.ok(host.textContent?.includes('0xabcdef…cdef01'))
    const liveRow = host.querySelector('[data-run-id="run-live"]')
    const otherRow = host.querySelector('[data-run-id="run-other"]')
    const staleRow = host.querySelector('[data-run-id="run-stale"]')
    const kRow = host.querySelector('[data-run-id="k-1"]')
    assert.ok(liveRow?.textContent?.includes('Running here'))
    assert.ok(otherRow?.textContent?.includes('Running') && !otherRow?.textContent?.includes('Running here'))
    const otherResumeBtn = Array.from(otherRow?.querySelectorAll('button') ?? []).find((b) => b.textContent?.includes('Resume'))
    assert.ok(otherResumeBtn instanceof HTMLButtonElement && otherResumeBtn.disabled, 'Active-elsewhere run within 5m must block Resume')
    assert.ok(staleRow?.textContent?.includes('Stale'))
    const staleResumeBtn = Array.from(staleRow?.querySelectorAll('button') ?? []).find((b) => b.textContent?.includes('Resume'))
    assert.ok(staleResumeBtn instanceof HTMLButtonElement && !staleResumeBtn.disabled, 'Stale run (>=5m) must allow Resume')
    assert.ok(kRow?.textContent?.includes('Kangaroo') && kRow?.textContent?.includes('3 workers') && kRow?.textContent?.includes('2,560 tested') && kRow?.textContent?.includes('1 match') && kRow?.textContent?.includes('18 DPs') && kRow?.textContent?.includes('9s'))
    console.log('PASS case 6: grouped panel renders wallet label, short address, Running here, Stale, 5m Resume block, metrics, Not synced, and removes checkbox')

    // Case 7: Filter tab + search + delete still work
    const kTab = Array.from(host.querySelectorAll('button[role="tab"]')).find((b) => b.textContent?.trim() === 'Kangaroo')
    assert.ok(kTab instanceof HTMLButtonElement)
    await act(async () => { kTab.click() })
    assert.equal(host.querySelector('[data-run-id="run-live"]'), null)
    assert.ok(host.querySelector('[data-run-id="k-1"]'))
    const searchInput = host.querySelector('input[type="search"]')
    assert.ok(searchInput instanceof HTMLInputElement)
    await act(async () => { triggerReactInputChange(searchInput, 'no-match-xyz') })
    assert.ok(host.textContent?.includes('No runs match the current filter or search.'))
    await act(async () => { triggerReactInputChange(searchInput, '') })
    const delBtn = host.querySelector('button[aria-label="Delete run k-1"]')
    assert.ok(delBtn instanceof HTMLButtonElement)
    await act(async () => { delBtn.click() })
    assert.equal(deletedId, 'k-1')
    console.log('PASS case 7: filter tabs, search, and delete work with grouped history')

    // Case 8: Sync upload never overwrites newer remote checkpoint with older local one
    const olderLocal = { ...recBase, id: 'clk-1', testedCount: 100, updatedAt: '2026-12-22T11:00:00.000Z', shardRanges: pkr.computeShardCheckpoints(parsed.totalCombinations, 2, [BigInt(100), BigInt(33000)]).shardRanges }
    const newerRemote = { ...recBase, id: 'clk-1', testedCount: 50, updatedAt: '2026-12-22T12:00:00.000Z', source: 'synced' as const, shardRanges: pkr.computeShardCheckpoints(parsed.totalCombinations, 2, [BigInt(50), BigInt(32800)]).shardRanges }
    assert.equal(pkr.getRecordsNeedingRemoteSync([olderLocal], [newerRemote], true).length, 0, 'Older local checkpoint must never overwrite newer remote')
    console.log('PASS case 8: older local checkpoint skipped when remote updatedAt is newer')

    console.log('\nALL PKR HISTORY TESTS PASSED')
  } finally {
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
