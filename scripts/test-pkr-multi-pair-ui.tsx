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

const assertNoHoverFocusShift = (btn: HTMLButtonElement, label: string): void => {
  const before = btn.className
  const tokens = before.split(/\s+/)
  assert.ok(!before.includes('hover:'), `${label} Start button must have zero hover:* classes: ${before}`)
  assert.ok(!tokens.some((t) => /^(focus|focus-visible):(bg-|text-|border-|ring|shadow|opacity)/.test(t)), `${label} Start must not shift visuals on focus: ${before}`)
  btn.dispatchEvent(new window.Event('mouseover', { bubbles: true }))
  btn.dispatchEvent(new window.Event('mouseenter', { bubbles: false }))
  btn.focus()
  assert.equal(btn.className, before, `${label} Start className must remain identical on hover/focus`)
  btn.dispatchEvent(new window.Event('mouseleave', { bubbles: false }))
  btn.blur()
}

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const prevFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch
  const dom = setupHappyDomEnv({ width: 1024, height: 900 })
  const [{ createRoot }, { PartialKeyMultiPairPanel }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/partial-key-recovery/partial-key-multi-pair-panel'),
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

    // 2. Idle Start button styling invariant (all idle enabled share identical bright style; zero hover/focus visual shift)
    const idleBtnClasses = [0, 1, 2].map((i) => getPairStartBtn(host, i)?.className ?? '')
    assert.equal(idleBtnClasses[0], idleBtnClasses[1], 'All idle Start buttons must share identical className')
    assert.equal(idleBtnClasses[1], idleBtnClasses[2], 'All idle Start buttons must share identical className')
    const btn0Enabled = getPairStartBtn(host, 0)
    assert.ok(btn0Enabled instanceof HTMLButtonElement && !btn0Enabled.disabled, 'Default idle pair Start is enabled')
    assertNoHoverFocusShift(btn0Enabled, 'idle-enabled-default')
    console.log('PASS idle Start button (enabled): identical across idle pairs, bright with zero hover/focus shift')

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

    // 4. 64-slot grid: expand via "Edit template", then test auto-pad, markers, and tap-to-toggle
    for (const label of ['Edit Pair #1 template', 'Edit Pair #2 template', 'Edit Pair #3 template']) {
      const toggle = host.querySelector(`button[aria-label="${label}"]`)
      assert.ok(toggle instanceof HTMLButtonElement, `${label} toggle button must exist`)
      await act(async () => { toggle.click() })
    }
    const tpl1 = host.querySelector('[aria-label="Pair #1 template"]') as HTMLTextAreaElement
    const tgt1 = host.querySelector('input[aria-label="Pair #1 target"]') as HTMLInputElement
    const tpl2 = host.querySelector('[aria-label="Pair #2 template"]') as HTMLTextAreaElement
    const tgt2 = host.querySelector('input[aria-label="Pair #2 target"]') as HTMLInputElement
    const tpl3 = host.querySelector('[aria-label="Pair #3 template"]') as HTMLTextAreaElement
    assert.ok(tpl1 instanceof HTMLTextAreaElement, 'Pair #1 template must be a textarea rendered by 64-slot grid')

    // Test shorter paste auto-pads with trailing _ to 64 chars
    await act(async () => {
      triggerReactInputChange(tpl1, '0123456789abcdef')
    })
    assert.equal(tpl1.value.length, 64, 'Pasted shorter template must be auto-padded to 64 chars')
    assert.equal(tpl1.value, '0123456789abcdef' + '_'.repeat(48), 'Pasted shorter template must append trailing _ blanks')
    console.log('PASS paste auto-pad: 16-hex characters auto-padded with 48 trailing blanks to 64')

    // Test blank markers: *, ?, and space are normalized to _
    await act(async () => {
      triggerReactInputChange(tpl1, '0123456789abcde*? 0123456789abcdef')
    })
    assert.equal(tpl1.value.length, 64, 'Normalized template must be 64 characters long')
    assert.equal(tpl1.value.slice(15, 18), '___', 'Blank markers *, ?, space must be converted to _')
    console.log('PASS paste blank markers: *, ?, and space normalized to _ and padded to 64')

    // Test tap-to-toggle slot grid
    await act(async () => {
      triggerReactInputChange(tpl1, TPL)
    })
    const card0 = host.querySelectorAll('[data-pair-id]')[0]
    const slot0Btn = Array.from(card0.querySelectorAll('button')).find((b) => b.getAttribute('aria-label')?.startsWith('Slot 0:'))
    assert.ok(slot0Btn instanceof HTMLButtonElement, 'Slot 0 button must exist in 64-slot grid')
    assert.ok(slot0Btn.getAttribute('aria-label')?.includes('0'), 'Slot 0 starts as 0')
    await act(async () => { slot0Btn.click() })
    assert.equal(tpl1.value[0], '_', 'Clicking slot 0 toggles fixed 0 to blank _')
    const slot0BtnBlank = Array.from(card0.querySelectorAll('button')).find((b) => b.getAttribute('aria-label')?.startsWith('Slot 0:'))
    assert.ok(slot0BtnBlank?.getAttribute('aria-label')?.includes('blank'), 'Slot 0 button aria-label reflects blank')
    await act(async () => { slot0BtnBlank?.click() })
    assert.equal(tpl1.value[0], '0', 'Clicking slot 0 again restores 0')
    console.log('PASS tap-to-toggle grid: slot 0 toggles fixed 0 -> blank _ -> fixed 0')

    await act(async () => {
      triggerReactInputChange(tpl1, TPL)
      triggerReactInputChange(tpl2, TPL)
      triggerReactInputChange(tpl3, TPL)
    })

    // Test disabled state from invalid template AND from invalid target vs enabled state
    await act(async () => { triggerReactInputChange(tpl1, 'invalid-template') })
    const start0InvalidTpl = getPairStartBtn(host, 0)
    assert.ok(start0InvalidTpl instanceof HTMLButtonElement && start0InvalidTpl.disabled)
    const invalidTplCls = start0InvalidTpl.className
    assertNoHoverFocusShift(start0InvalidTpl, 'idle-invalid-template')

    await act(async () => { triggerReactInputChange(tpl1, TPL) })
    const getStartAllBtn = (): HTMLButtonElement | undefined =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Start all'))
    assert.ok(host.textContent?.includes('Optional ('), 'Empty target must show Optional label')
    const start0Enabled = getPairStartBtn(host, 0)
    assert.ok(start0Enabled instanceof HTMLButtonElement && !start0Enabled.disabled)
    assert.ok(getStartAllBtn() && !getStartAllBtn()?.disabled)
    const enabledCls = start0Enabled.className
    assertNoHoverFocusShift(start0Enabled, 'idle-enabled')

    await act(async () => { triggerReactInputChange(tgt1, 'not-an-address') })
    const start0Disabled = getPairStartBtn(host, 0)
    assert.ok(start0Disabled instanceof HTMLButtonElement && start0Disabled.disabled)
    assert.ok(getStartAllBtn()?.disabled)
    const disabledCls = start0Disabled.className
    assertNoHoverFocusShift(start0Disabled, 'idle-invalid-target')

    assert.equal(invalidTplCls, disabledCls, 'Invalid template and invalid target share dimmed disabled styling')
    assert.notEqual(enabledCls, disabledCls, 'Enabled and disabled idle Start buttons must look clearly distinct')
    const enabledTokens = enabledCls.split(/\s+/)
    const disabledTokens = disabledCls.split(/\s+/)
    assert.ok(enabledTokens.includes('bg-sky-500') && enabledTokens.includes('text-slate-950') && enabledTokens.includes('cursor-pointer'), `Enabled Start must look bright & clickable: ${enabledCls}`)
    assert.ok(!enabledTokens.includes('opacity-50') && !enabledTokens.includes('cursor-not-allowed'))
    assert.ok(disabledTokens.includes('bg-slate-900/60') && disabledTokens.includes('text-slate-500') && disabledTokens.includes('opacity-50') && disabledTokens.includes('cursor-not-allowed'), `Disabled Start must look dimmed & non-clickable: ${disabledCls}`)
    assert.ok(!disabledTokens.includes('bg-sky-500') && !disabledTokens.includes('cursor-pointer'))
    console.log('PASS enabled vs disabled idle Start: bright bg-sky-500/cursor-pointer vs dimmed opacity-50/cursor-not-allowed, zero hover/focus change')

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
