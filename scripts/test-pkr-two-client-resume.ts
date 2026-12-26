// scripts/test-pkr-two-client-resume.ts — Two-client resume, 5m active-elsewhere block, older-checkpoint guard, legacy migration, and Not synced failure
import assert from 'node:assert/strict'
import { setupHappyDomEnv } from './test-dom-env'
import {
  buildRecoveryHistoryRecord,
  computeTemplateSignature,
  fetchRemoteRecoveryTemplate,
  getRecordsNeedingRemoteSync,
  isRunActiveElsewhereRecently,
  migrateLegacyLocalTemplates,
  parseKeyTemplate,
  PKR_SAVE_TEMPLATES_KEY,
  PKR_TEMPLATES_KEY,
  resolveRunDisplayStatus,
  saveRemoteRecoveryTemplate,
} from '../lib/partial-key-recovery'

const TEMPLATE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'

const main = async (): Promise<void> => {
  const dom = setupHappyDomEnv({ width: 1280, height: 800 })
  const origFetch = globalThis.fetch

  // In-memory mock server simulating MongoDB recovery_templates + owner scoping
  const serverTemplates = new Map<string, { runId: string; templateSignature: string; rawTemplate: string; granularity: 'nibble' | 'byte'; updatedAt: string }>()
  let failNextSave = false

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString()
    const method = (init?.method ?? 'GET').toUpperCase()
    const m = url.match(/\/api\/secrets\/recovery-templates\/([^/?#]+)/)
    if (!m) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
    const runId = decodeURIComponent(m[1])
    if (method === 'PUT' || method === 'POST') {
      if (failNextSave) return new Response(JSON.stringify({ error: 'Service down' }), { status: 503 })
      const body = JSON.parse(String(init?.body ?? '{}')) as { rawTemplate: string; granularity: 'nibble' | 'byte' }
      const parsed = parseKeyTemplate(body.rawTemplate, body.granularity)
      const sig = computeTemplateSignature(parsed.normalizedTemplate, body.granularity)
      serverTemplates.set(runId, { runId, templateSignature: sig, rawTemplate: parsed.normalizedTemplate, granularity: body.granularity, updatedAt: new Date().toISOString() })
      return new Response(JSON.stringify({ ok: true, runId, templateSignature: sig, granularity: body.granularity }), { status: 200 })
    }
    if (method === 'GET') {
      const found = serverTemplates.get(runId)
      if (!found) return new Response(JSON.stringify({ error: 'Template not found' }), { status: 404 })
      return new Response(JSON.stringify(found), { status: 200 })
    }
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 })
  }) as typeof fetch

  try {
    const parsed = parseKeyTemplate(TEMPLATE, 'nibble')
    const sig = computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
    const nowMs = Date.parse('2026-12-22T12:00:00.000Z')

    // 1. Client A saves template via server route
    const savedA = await saveRemoteRecoveryTemplate({ runId: 'run-a-1', rawTemplate: TEMPLATE, granularity: 'nibble' })
    assert.equal(savedA, true)
    console.log('PASS client A: saved template via /api/secrets/recovery-templates/run-a-1')

    // 2. Client B loads template from server route (no local cache) and blocks Resume while active within 5m
    const recActive = buildRecoveryHistoryRecord({
      id: 'run-a-1', createdAt: '2026-12-22T11:55:00.000Z', parsed, templateSignature: sig,
      engineMode: 'linear', status: 'running', workerCount: 2, shardOffsets: [BigInt(100), BigInt(32800)],
      testedCount: 132, elapsedMs: 60_000, matchCount: 0, updatedByDeviceId: 'dev-client-a',
    })
    const activeCopy = { ...recActive, updatedAt: new Date(nowMs - 2 * 60_000).toISOString() }
    assert.equal(isRunActiveElsewhereRecently(activeCopy, null, nowMs, 'dev-client-b'), true)
    assert.equal(isRunActiveElsewhereRecently(activeCopy, null, nowMs, 'dev-client-a'), false)
    assert.equal(resolveRunDisplayStatus(activeCopy, null, nowMs).label, 'Running')
    assert.equal(resolveRunDisplayStatus(activeCopy, 'run-a-1', nowMs).label, 'Running here')

    const staleCopy = { ...recActive, updatedAt: new Date(nowMs - 6 * 60_000).toISOString() }
    assert.equal(isRunActiveElsewhereRecently(staleCopy, null, nowMs, 'dev-client-b'), false)
    assert.equal(resolveRunDisplayStatus(staleCopy, null, nowMs).label, 'Stale')
    const loadedByB = await fetchRemoteRecoveryTemplate('run-a-1')
    assert.ok(loadedByB)
    assert.equal(loadedByB.rawTemplate, parsed.normalizedTemplate)
    assert.equal(loadedByB.templateSignature, sig)
    console.log('PASS client B: loaded template from server, blocked active <5m Resume, allowed >=5m Stale Resume')

    // 3. Older checkpoint never overwrites newer remote checkpoint
    const olderLocal = { ...recActive, testedCount: 10, updatedAt: new Date(nowMs - 10 * 60_000).toISOString() }
    const newerRemote = { ...recActive, testedCount: 132, updatedAt: new Date(nowMs - 1 * 60_000).toISOString(), source: 'synced' as const }
    assert.equal(getRecordsNeedingRemoteSync([olderLocal], [newerRemote], true).length, 0)
    console.log('PASS monotonic checkpoint: older local checkpoint never overwrites newer remote')

    // 4. Legacy local template cache migrates once to server then clears
    const legacyRun = { ...recActive, id: 'run-legacy-1' }
    window.localStorage.setItem(PKR_TEMPLATES_KEY, JSON.stringify({ [sig]: { rawTemplate: TEMPLATE, savedAt: '2026-12-20T00:00:00.000Z' } }))
    window.localStorage.setItem(PKR_SAVE_TEMPLATES_KEY, '1')
    const mig = await migrateLegacyLocalTemplates([legacyRun])
    assert.equal(mig.uploaded, 1)
    assert.equal(mig.cleared, true)
    assert.equal(window.localStorage.getItem(PKR_TEMPLATES_KEY), null)
    assert.equal(window.localStorage.getItem(PKR_SAVE_TEMPLATES_KEY), null)
    assert.equal((await fetchRemoteRecoveryTemplate('run-legacy-1'))?.rawTemplate, parsed.normalizedTemplate)
    console.log('PASS migration: uploaded existing local template once and cleared localStorage keys')

    // 5. Failed save returns false so UI displays "Not synced"
    failNextSave = true
    const failedSave = await saveRemoteRecoveryTemplate({ runId: 'run-fail-1', rawTemplate: TEMPLATE, granularity: 'nibble' })
    assert.equal(failedSave, false)
    console.log('PASS failed save: returns false so UI marks run as Not synced')

    console.log('\nALL TWO-CLIENT RESUME TESTS PASSED')
  } finally {
    globalThis.fetch = origFetch
    dom.cleanup()
  }
}

main().catch((err: unknown) => { console.error(err); process.exit(1) })
