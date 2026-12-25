// scripts/test-pkr-multi-pair-ui.tsx — Multi-pair DOM test: 3-pair add/remove renumbering, steady idle Start button, running/queued style, optional target, and worker controls
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv, triggerReactInputChange } from './test-dom-env'

const TPL = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'.slice(0, 62) + '__'
const ADDR_1 = '0x1111111111111111111111111111111111111111'
const ADDR_2 = '0x2222222222222222222222222222222222222222'

const getCardLabels = (host: HTMLElement): string[] =>
  Array.from(host.querySelectorAll('[data-pair-label]')).map((el) => el.getAttribute('data-pair-label') ?? '')

const getPairStartBtn = (host: HTMLElement, index: number): HTMLButtonElement | undefined =>
  Array.from(host.querySelectorAll('[data-pair-id]')[index].querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Start')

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
    // 1. 3-pair add/remove renumbering test under hardwareConcurrency=5 (budget=4w)
    await act(async () => { root.render(<PartialKeyMultiPairPanel hardwareConcurrency={5} />) })
    assert.ok(host.textContent?.includes('Budget: 4w'), 'Budget must equal hardwareConcurrency - 1 (4w)')
    assert.deepEqual(getCardLabels(host), ['Pair #1'])

    const addBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Add pair'))
    assert.ok(addBtn instanceof HTMLButtonElement)
    await act(async () => { addBtn.click() })
    await act(async () => { addBtn.click() })
    assert.deepEqual(getCardLabels(host), ['Pair #1', 'Pair #2', 'Pair #3'], 'Adding 2 pairs yields Pair #1, #2, #3')

    const secondIdBefore = host.querySelectorAll('[data-pair-id]')[1].getAttribute('data-pair-id')
    const thirdIdBefore = host.querySelectorAll('[data-pair-id]')[2].getAttribute('data-pair-id')
    const rmPair2 = host.querySelector('button[aria-label="Remove Pair #2"]')
    assert.ok(rmPair2 instanceof HTMLButtonElement, 'Remove Pair #2 button must exist')
    await act(async () => { rmPair2.click() })
    assert.deepEqual(getCardLabels(host), ['Pair #1', 'Pair #2'], 'Removing Pair #2 must renumber remaining to Pair #1, Pair #2')
    assert.equal(host.querySelectorAll('[data-pair-id]')[1].getAttribute('data-pair-id'), thirdIdBefore, 'Former Pair #3 moves to index 1')
    assert.notEqual(secondIdBefore, thirdIdBefore)

    await act(async () => { addBtn.click() })
    assert.deepEqual(getCardLabels(host), ['Pair #1', 'Pair #2', 'Pair #3'], 'Adding again yields sequential Pair #1, #2, #3 with no duplicate label')
    console.log('PASS 3-pair add/remove renumbering: [#1,#2,#3] -> rm #2 -> [#1,#2] -> add -> [#1,#2,#3]')

    // 2. Idle Start button styling invariant (no hover/focus visual shift)
    const idleBtnClasses = [0, 1, 2].map((i) => getPairStartBtn(host, i)?.className ?? '')
    assert.equal(idleBtnClasses[0], idleBtnClasses[1], 'All idle Start buttons must share identical className')
    assert.equal(idleBtnClasses[1], idleBtnClasses[2], 'All idle Start buttons must share identical className')
    for (const cls of idleBtnClasses) {
      assert.ok(!cls.includes('hover:'), `Idle Start button must not change on hover: ${cls}`)
      assert.ok(!cls.includes('focus:bg-') && !cls.includes('focus-visible:bg-') && !cls.includes('focus:ring') && !cls.includes('focus-visible:ring'), `Idle Start button must not change on focus: ${cls}`)
    }
    console.log('PASS idle Start button styling: identical across all idle pairs with zero hover/focus shifts')

    // 3. Per-pair worker-count control defaults to budget=4, clamped [1, 4]
    const wInput1 = host.querySelector('input[aria-label="Pair #1 workers"]') as HTMLInputElement
    const wInput2 = host.querySelector('input[aria-label="Pair #2 workers"]') as HTMLInputElement
    const wInput3 = host.querySelector('input[aria-label="Pair #3 workers"]') as HTMLInputElement
    assert.equal(wInput1.value, '4')
    assert.equal(wInput2.value, '4')
    assert.equal(wInput3.value, '4')
    await act(async () => {
      triggerReactInputChange(wInput1, '2')
      triggerReactInputChange(wInput2, '2')
      triggerReactInputChange(wInput3, '2')
    })
    assert.equal(wInput1.value, '2')
    assert.equal(wInput2.value, '2')
    console.log('PASS per-pair worker control: defaults to hardwareConcurrency-1 (4), accepts 2w')

    // 4. Optional target + invalid target validation + running/queued state distinction
    const tpl1 = host.querySelector('input[aria-label="Pair #1 template"]') as HTMLInputElement
    const tgt1 = host.querySelector('input[aria-label="Pair #1 target"]') as HTMLInputElement
    const tpl2 = host.querySelector('input[aria-label="Pair #2 template"]') as HTMLInputElement
    const tgt2 = host.querySelector('input[aria-label="Pair #2 target"]') as HTMLInputElement
    const tpl3 = host.querySelector('input[aria-label="Pair #3 template"]') as HTMLInputElement
    await act(async () => {
      triggerReactInputChange(tpl1, TPL)
      triggerReactInputChange(tpl2, TPL)
      triggerReactInputChange(tpl3, TPL)
    })

    const getStartAllBtn = (): HTMLButtonElement | undefined =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Start all'))
    assert.ok(host.textContent?.includes('Optional ('), 'Empty target must show Optional label')
    assert.ok(getPairStartBtn(host, 0) && !getPairStartBtn(host, 0)?.disabled)
    assert.ok(getStartAllBtn() && !getStartAllBtn()?.disabled)

    await act(async () => { triggerReactInputChange(tgt1, 'not-an-address') })
    assert.ok(getPairStartBtn(host, 0)?.disabled)
    assert.ok(getStartAllBtn()?.disabled)

    await act(async () => {
      triggerReactInputChange(tgt1, ADDR_1)
      triggerReactInputChange(tgt2, ADDR_2)
    })
    const startAllBtn = getStartAllBtn()
    assert.ok(startAllBtn instanceof HTMLButtonElement && !startAllBtn.disabled)
    await act(async () => { startAllBtn.click() })

    const cards = host.querySelectorAll('[data-pair-id]')
    assert.equal(cards[0].getAttribute('data-pair-status'), 'running')
    assert.equal(cards[1].getAttribute('data-pair-status'), 'running')
    assert.equal(cards[2].getAttribute('data-pair-status'), 'queued')
    assert.ok(cards[0].textContent?.includes('2w split'), 'Pair #1 must show 2w split')
    assert.ok(cards[1].textContent?.includes('2w split'), 'Pair #2 must show 2w split')
    assert.ok(cards[0].className.includes('border-sky-500/60'), 'Running card must have distinct sky border')
    assert.ok(cards[2].className.includes('border-amber-500/50'), 'Queued card must have distinct amber border')
    assert.ok(host.textContent?.includes('2 running · 1 queued'))
    console.log('PASS 3-pair run (budget=4w, 2w each): #1 running (2w), #2 running (2w), #3 queued with distinct styles')

    const stopAllBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Stop all'))
    assert.ok(stopAllBtn instanceof HTMLButtonElement)
    await act(async () => { stopAllBtn.click() })
    assert.equal(host.querySelectorAll('[data-pair-id]')[0].getAttribute('data-pair-status'), 'stopped')
    assert.equal(host.querySelectorAll('[data-pair-id]')[1].getAttribute('data-pair-status'), 'stopped')
    assert.equal(host.querySelectorAll('[data-pair-id]')[2].getAttribute('data-pair-status'), 'stopped')
    console.log('PASS stop all: all 3 pairs transitioned to stopped')
    console.log('\nALL MULTI-PAIR UI TESTS PASSED')
  } finally {
    globalThis.fetch = prevFetch
    await act(async () => { root.unmount() })
    host.remove()
    dom.cleanup()
  }
}

void run()
