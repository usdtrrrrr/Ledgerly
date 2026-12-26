// scripts/test-pkr-force-resume.tsx — Verify same-session deviceId prevents false-positive locks and Force Resume requires explicit click with warning
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Window } from 'happy-dom'
import { PartialKeyRecoveryHistoryRow } from '../components/vault/partial-key-recovery/partial-key-recovery-history-row'
import { PartialKeyRecoveryResumeStrip } from '../components/vault/partial-key-recovery/partial-key-recovery-resume-strip'
import {
  buildRecoveryHistoryRecord,
  computeTemplateSignature,
  getOrCreatePkrDeviceId,
  isRunActiveElsewhereRecently,
  parseKeyTemplate,
  sanitizeRecoveryHistoryRecord,
  selectRecoveryEngine,
  setPkrDeviceIdForTests,
  toRemoteSyncPayload,
  type RecoveryHistoryRecord,
} from '../lib/partial-key-recovery'
import { buildLaunchRunPlan } from '../lib/partial-key-recovery/launch-wiring'
import { computePkrTargetChecks } from '../lib/partial-key-recovery/resume-wiring'

const win = new Window({ url: 'http://localhost:3000/recover/partial-key' })
Object.defineProperty(globalThis, 'window', { value: win, configurable: true })
Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true })
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true })
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true })

const TPL = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab____'

const makeRecord = (id: string, deviceId: string | undefined, ageMs: number, nowMs: number): RecoveryHistoryRecord => {
  const parsed = parseKeyTemplate(TPL, 'nibble')
  assert.ok(parsed.isValid)
  const sig = computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
  const built = buildRecoveryHistoryRecord({
    id,
    createdAt: new Date(nowMs - ageMs).toISOString(),
    parsed,
    templateSignature: sig,
    engineMode: 'linear',
    status: 'running',
    workerCount: 2,
    shardOffsets: [BigInt(128), BigInt(32896)],
    testedCount: 256,
    elapsedMs: 5000,
    matchCount: 0,
    updatedByDeviceId: deviceId,
  })
  return {
    ...built,
    updatedByDeviceId: deviceId,
    updatedAt: new Date(nowMs - ageMs).toISOString(),
  }
}

const run = async (): Promise<void> => {
  const nowMs = Date.now()
  const parsed = parseKeyTemplate(TPL, 'nibble')
  assert.ok(parsed.isValid)
  const sig = computeTemplateSignature(parsed.normalizedTemplate, 'nibble')
  const checks = computePkrTargetChecks('', '', '')
  const engineSelection = selectRecoveryEngine(null, '')

  // 1. Same-session false-positive test (unified coordinator Pair #1 id vs single-run id AND reload with liveRunId=null)
  setPkrDeviceIdForTests('dev-local-browser-001')
  assert.equal(getOrCreatePkrDeviceId(), 'dev-local-browser-001')

  const ownPair1Rec = buildRecoveryHistoryRecord({
    id: 'pkr-pair-initial-1',
    createdAt: new Date(nowMs - 10_000).toISOString(),
    parsed,
    templateSignature: sig,
    engineMode: 'linear',
    status: 'running',
    workerCount: 2,
    shardOffsets: [BigInt(64), BigInt(32832)],
    testedCount: 128,
    elapsedMs: 2000,
    matchCount: 0,
  })
  assert.equal(ownPair1Rec.updatedByDeviceId, 'dev-local-browser-001', 'buildRecoveryHistoryRecord stamps local deviceId')

  // Round-trip through sanitize & remote sync payload preserves updatedByDeviceId
  const roundTripped = sanitizeRecoveryHistoryRecord(toRemoteSyncPayload(ownPair1Rec), 'synced')
  assert.ok(roundTripped)
  assert.equal(roundTripped.updatedByDeviceId, 'dev-local-browser-001', 'updatedByDeviceId survives sync payload round-trip')

  assert.equal(isRunActiveElsewhereRecently(roundTripped, 'pkr-run-different-id', nowMs), false, 'Different run id from same device is NOT blocked')
  assert.equal(isRunActiveElsewhereRecently(roundTripped, null, nowMs), false, 'Reload with liveRunId=null from same device is NOT blocked')

  const ownPlan = buildLaunchRunPlan({
    parsed,
    isTargetInvalid: false,
    addrCheck: checks.addrCheck,
    pubCheck: checks.pubCheck,
    secondaryCheck: checks.secondaryCheck,
    resumeSaved: true,
    overrideRecord: roundTripped,
    activeResumeRecord: roundTripped,
    liveRunId: null,
    templateSig: sig,
    selectedWorkers: 2,
    engineSelection,
    contiguousRange: null,
  })
  assert.equal(ownPlan.ok, true, 'Same-device checkpoint resumes cleanly without Force Resume')

  // History row & resume strip do NOT show Force Resume for own device
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(
      React.createElement('div', null,
        React.createElement(PartialKeyRecoveryHistoryRow, {
          run: roundTripped, liveRunId: null, nowMs, disabled: false,
          onResumeRecord: () => {}, onLoadRerunRecord: () => {}, onDeleteRecord: () => {},
        }),
        React.createElement(PartialKeyRecoveryResumeStrip, {
          record: roundTripped, awaitsTemplatePaste: false, templateSignatureMatches: true,
          disabled: false, activeElsewhere: false,
          onResumeNext: () => {}, onRestartZero: () => {}, onClearCheckpoint: () => {},
        }),
      ),
    )
  })
  assert.ok(!host.textContent?.includes('Force Resume'), 'Force Resume hidden when not blocked')
  console.log('PASS same-session false-positive: Pair #1 & reload NOT blocked, Force Resume hidden')

  // 2. Real multi-device block + explicit Force Resume test
  const otherDeviceRec = makeRecord('pkr-pair-initial-1', 'dev-other-laptop-999', 30_000, nowMs)
  assert.equal(isRunActiveElsewhereRecently(otherDeviceRec, null, nowMs), true, 'Other device active <5m IS blocked')

  const blockedPlan = buildLaunchRunPlan({
    parsed, isTargetInvalid: false, addrCheck: checks.addrCheck, pubCheck: checks.pubCheck, secondaryCheck: checks.secondaryCheck,
    resumeSaved: true, overrideRecord: otherDeviceRec, activeResumeRecord: otherDeviceRec,
    liveRunId: null, templateSig: sig, selectedWorkers: 2, engineSelection, contiguousRange: null,
  })
  assert.equal(blockedPlan.ok, false, 'Normal Resume blocked on active other-device run')
  assert.ok(blockedPlan.error?.includes('updated elsewhere within the last 5 minutes'))

  const forcedPlan = buildLaunchRunPlan({
    parsed, isTargetInvalid: false, addrCheck: checks.addrCheck, pubCheck: checks.pubCheck, secondaryCheck: checks.secondaryCheck,
    resumeSaved: true, overrideRecord: otherDeviceRec, activeResumeRecord: otherDeviceRec,
    liveRunId: null, templateSig: sig, selectedWorkers: 2, engineSelection, contiguousRange: null, force: true,
  })
  assert.equal(forcedPlan.ok, true, 'Explicit force=true allows resuming over other-device lock')

  // Legacy record without updatedByDeviceId still conservatively blocks within 5m
  const legacyRec = makeRecord('legacy-run-1', undefined, 30_000, nowMs)
  assert.equal(isRunActiveElsewhereRecently(legacyRec, null, nowMs), true, 'Legacy record without deviceId still blocks <5m')

  let rowForced: boolean | undefined = false
  let stripForced: boolean | undefined = false
  await act(async () => {
    root.render(
      React.createElement('div', null,
        React.createElement(PartialKeyRecoveryHistoryRow, {
          run: otherDeviceRec, liveRunId: null, nowMs, disabled: false,
          onResumeRecord: (_r, force) => { rowForced = force },
          onLoadRerunRecord: () => {}, onDeleteRecord: () => {},
        }),
        React.createElement(PartialKeyRecoveryResumeStrip, {
          record: otherDeviceRec, awaitsTemplatePaste: false, templateSignatureMatches: true,
          disabled: false, activeElsewhere: true,
          onResumeNext: (_r, force) => { stripForced = force },
          onRestartZero: () => {}, onClearCheckpoint: () => {},
        }),
      ),
    )
  })
  const buttons = Array.from(host.querySelectorAll('button'))
  const disabledResume = buttons.find((b) => b.textContent?.trim() === 'Resume')
  const disabledResumeNext = buttons.find((b) => b.textContent?.trim() === 'Resume Next')
  assert.ok(disabledResume?.disabled, 'Normal Resume button stays disabled when blocked')
  assert.ok(disabledResumeNext?.disabled, 'Normal Resume Next button stays disabled when blocked')
  assert.ok(host.textContent?.includes("overwrite another device's progress"), 'One-line overwrite warning rendered')

  const forceButtons = buttons.filter((b) => b.textContent?.trim() === 'Force Resume')
  assert.equal(forceButtons.length, 2, 'Force Resume shown on both blocked History Row and Resume Strip')
  await act(async () => { forceButtons[0].click(); forceButtons[1].click() })
  assert.equal(rowForced, true, 'History Row Force Resume passes force=true')
  assert.equal(stripForced, true, 'Resume Strip Force Resume passes force=true')

  await act(async () => { root.unmount() })
  host.remove()
  setPkrDeviceIdForTests(null)
  console.log('PASS multi-device block + explicit Force Resume + warning verified')
  console.log('\nALL PKR SAME-SESSION & FORCE RESUME TESTS PASSED')
}

void run()
