// scripts/test-pkr-single-view-collapse.tsx — Render test for /recover/partial-key single-view merge, collapsed/expanded template grid, and Pair #1 workerCount sync
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv, triggerReactInputChange } from './test-dom-env'

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const prevFetch = globalThis.fetch
  const prevSelf = Reflect.get(globalThis, 'self')
  globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch
  const dom = setupHappyDomEnv({ width: 1024, height: 900 })
  Reflect.set(globalThis, 'self', dom.win)
  const [{ createRoot }, { PartialKeyRecoveryRouteClient }, { usePartialKeyCoordinatorStore }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-route-client'),
    import('../store/partial-key-coordinator'),
  ])

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    usePartialKeyCoordinatorStore.getState().resetForTests()
    await act(async () => {
      root.render(<PartialKeyRecoveryRouteClient />)
    })

    // 1. Single-view merge: Multi-Pair Queue is the sole view, Pair #1 present immediately
    assert.ok(host.textContent?.includes('Multi-Pair Queue'), 'Multi-Pair Queue heading must render')
    assert.equal(host.querySelectorAll('[data-pair-id]').length, 1, 'Pair #1 card must be present on initial load without clicking Add pair')
    assert.equal(host.querySelector('[data-pair-label="Pair #1"]')?.textContent, 'Pair #1')
    assert.equal(host.querySelector('input[aria-label="Single run workers"]'), null, 'Separate top single-run panel must be removed')
    assert.equal(host.querySelectorAll('section[aria-label="Multi-pair Partial Key Recovery"]').length, 1)
    assert.ok(host.querySelector('button[aria-label="Pair #1 start offset: Start"]'), 'Start offset quick button must remain present on card')
    assert.ok(host.querySelector('input[aria-label^="Pair #1 start offset "]'), 'Start offset numeric input must remain present on card')
    console.log('PASS single-view merge: Multi-Pair Queue sole view with Pair #1 present on page load')

    // 2. Default collapsed state: compact summary visible, 64-slot grid hidden
    const summaryEl = host.querySelector('[data-template-summary="Pair #1"]')
    assert.ok(summaryEl, 'Compact template summary must render for Pair #1')
    assert.ok(summaryEl.textContent?.includes('60 known · 4 blank: 60–63'), `Unexpected summary text: ${summaryEl.textContent}`)
    assert.equal(host.querySelectorAll('button[aria-label^="Slot "]').length, 0, '64-slot grid must start collapsed')
    const editBtn = host.querySelector('button[aria-label="Edit Pair #1 template"]')
    assert.ok(editBtn instanceof HTMLButtonElement, 'Edit template button must exist')
    assert.equal(editBtn.getAttribute('aria-expanded'), 'false')
    console.log('PASS collapsed default: "60 known · 4 blank: 60–63" shown with 0 slot buttons mounted')

    // 3. Expand via Edit template: existing PartialKeyRecoveryGrid renders 64 slots + paste auto-pad
    await act(async () => { editBtn.click() })
    const hideBtn = host.querySelector('button[aria-label="Hide Pair #1 template"]')
    assert.ok(hideBtn instanceof HTMLButtonElement, 'Toggle must switch to Hide template')
    assert.equal(hideBtn.getAttribute('aria-expanded'), 'true')
    assert.equal(host.querySelectorAll('button[aria-label^="Slot "]').length, 64, 'Expanded grid must render all 64 slots')
    const tpl = host.querySelector('textarea[aria-label="Pair #1 template"]') as HTMLTextAreaElement
    assert.ok(tpl instanceof HTMLTextAreaElement, 'Expanded grid must expose template paste textarea')

    await act(async () => { triggerReactInputChange(tpl, '0123456789abcdef') })
    assert.equal(tpl.value, '0123456789abcdef' + '_'.repeat(48), 'Paste auto-pad to 64 must work inside expanded grid')
    const slot0 = host.querySelector('button[aria-label="Slot 0: 0"]')
    assert.ok(slot0 instanceof HTMLButtonElement, 'Slot 0 must show 0 after paste')
    await act(async () => { slot0.click() })
    assert.equal(tpl.value[0], '_', 'Tap-to-toggle inside expanded grid must toggle slot 0 to blank')
    console.log('PASS expanded grid: 64 slots, paste auto-pad, and tap-to-toggle reused cleanly')

    // 4. Collapse again: grid unmounts and summary reflects updated positions
    await act(async () => { hideBtn.click() })
    assert.equal(host.querySelectorAll('button[aria-label^="Slot "]').length, 0, 'Grid must unmount on collapse')
    const updatedSummary = host.querySelector('[data-template-summary="Pair #1"]')?.textContent ?? ''
    assert.ok(updatedSummary.includes('15 known · 49 blank: 0, 16–63'), `Unexpected updated summary: ${updatedSummary}`)
    console.log('PASS re-collapse: summary updated to "15 known · 49 blank: 0, 16–63" and grid hidden')

    // 5. Pair #1 default workerCount tracks setBudget until explicitly changed
    await act(async () => {
      const store = usePartialKeyCoordinatorStore.getState()
      store.resetForTests()
      store.setBudget(4)
      assert.equal(usePartialKeyCoordinatorStore.getState().pairs[0]?.workerCount, 4, 'Default Pair #1 workerCount must follow setBudget(4)')
      store.setBudget(6)
      assert.equal(usePartialKeyCoordinatorStore.getState().pairs[0]?.workerCount, 6, 'Default Pair #1 workerCount must follow setBudget(6)')
      store.updatePair(usePartialKeyCoordinatorStore.getState().pairs[0].id, { workerCount: 2 })
      store.setBudget(8)
      assert.equal(usePartialKeyCoordinatorStore.getState().pairs[0]?.workerCount, 2, 'Custom Pair #1 workerCount must be preserved on budget increase')
      store.setBudget(1)
      assert.equal(usePartialKeyCoordinatorStore.getState().pairs[0]?.workerCount, 1, 'Custom Pair #1 workerCount must clamp when budget drops below it')
    })
    console.log('PASS Pair #1 workerCount sync: tracks budget when default, preserves/clamps custom choice')
    console.log('\nALL SINGLE-VIEW & COLLAPSE TESTS PASSED')
  } finally {
    globalThis.fetch = prevFetch
    Reflect.set(globalThis, 'self', prevSelf)
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
