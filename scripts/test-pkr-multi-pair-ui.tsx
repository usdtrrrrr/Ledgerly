// scripts/test-pkr-multi-pair-ui.tsx — Two-pair UI DOM test verifying Add pair, queued state, worker split, Start all, and Stop all
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv, triggerReactInputChange } from './test-dom-env'

const TPL = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'.slice(0, 62) + '__'
const ADDR_1 = '0x1111111111111111111111111111111111111111'
const ADDR_2 = '0x2222222222222222222222222222222222222222'

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch
  const dom = setupHappyDomEnv({ width: 1024, height: 900 })
  const [{ createRoot }, { PartialKeyMultiPairPanel }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/partial-key-multi-pair-panel'),
  ])

  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)

  try {
    // hardwareConcurrency=2 => budget=1 worker, so starting 2 pairs runs Pair #1 (1w split) and queues Pair #2
    await act(async () => { root.render(<PartialKeyMultiPairPanel hardwareConcurrency={2} />) })
    assert.ok(host.textContent?.includes('Budget: 1w'), 'Should show worker budget = hardwareConcurrency - 1')

    const addBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Add pair'))
    assert.ok(addBtn instanceof HTMLButtonElement, 'Add pair button must render')
    await act(async () => { addBtn.click() })

    const cards = Array.from(host.querySelectorAll('[data-pair-id]'))
    assert.equal(cards.length, 2, 'Two pair cards must render after clicking Add pair')

    const tpl1 = host.querySelector('input[aria-label="Pair #1 template"]') as HTMLInputElement
    const tgt1 = host.querySelector('input[aria-label="Pair #1 target"]') as HTMLInputElement
    const tpl2 = host.querySelector('input[aria-label="Pair #2 template"]') as HTMLInputElement
    const tgt2 = host.querySelector('input[aria-label="Pair #2 target"]') as HTMLInputElement
    await act(async () => {
      triggerReactInputChange(tpl1, TPL)
      triggerReactInputChange(tpl2, TPL)
    })

    const getStartAllBtn = (): HTMLButtonElement | undefined =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Start all'))
    const getPairStartBtn = (index: number): HTMLButtonElement | undefined =>
      Array.from(host.querySelectorAll('[data-pair-id]')[index].querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Start')

    assert.ok(host.textContent?.includes('Optional ('), 'Empty target must show Optional label')
    assert.ok(getPairStartBtn(0) && !getPairStartBtn(0)?.disabled, 'Pair #1 Start must stay enabled when target is empty')
    assert.ok(getStartAllBtn() && !getStartAllBtn()?.disabled, 'Start all must stay enabled when targets are empty')
    console.log('PASS empty-target UI: Optional label shown, Start & Start all enabled')

    await act(async () => {
      triggerReactInputChange(tgt1, 'not-an-address')
    })
    assert.ok(getPairStartBtn(0)?.disabled, 'Pair #1 Start must disable for invalid non-empty target')
    assert.ok(getStartAllBtn()?.disabled, 'Start all must disable when any pair has an invalid non-empty target')
    console.log('PASS invalid-target UI: Start & Start all disabled for malformed non-empty target')

    await act(async () => {
      triggerReactInputChange(tgt1, ADDR_1)
      triggerReactInputChange(tgt2, ADDR_2)
    })

    const startAllBtn = getStartAllBtn()
    assert.ok(startAllBtn instanceof HTMLButtonElement && !startAllBtn.disabled, 'Start all must enable with valid pairs')
    await act(async () => { startAllBtn.click() })

    const p1 = host.querySelectorAll('[data-pair-id]')[0]
    const p2 = host.querySelectorAll('[data-pair-id]')[1]
    assert.equal(p1.getAttribute('data-pair-status'), 'running', 'Pair #1 must be running')
    assert.equal(p2.getAttribute('data-pair-status'), 'queued', 'Pair #2 must show queued when worker budget is full')
    assert.ok(p1.textContent?.includes('1w split'), 'Pair #1 must display worker split')
    assert.ok(host.textContent?.includes('1 running · 1 queued'), 'Summary header must show running/queued counts')
    console.log('PASS two-pair queue: Pair #1 running (1w split), Pair #2 queued under budget=1w')

    const stopAllBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Stop all'))
    assert.ok(stopAllBtn instanceof HTMLButtonElement)
    await act(async () => { stopAllBtn.click() })
    assert.equal(host.querySelectorAll('[data-pair-id]')[0].getAttribute('data-pair-status'), 'stopped')
    assert.equal(host.querySelectorAll('[data-pair-id]')[1].getAttribute('data-pair-status'), 'stopped')
    console.log('PASS stop all: both pairs cleanly transitioned to stopped')
    console.log('\nALL MULTI-PAIR UI TESTS PASSED')
  } finally {
    globalThis.fetch = prevFetch
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
