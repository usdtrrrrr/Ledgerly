// scripts/test-pkr-vanity-worker-parity.tsx — Verify Vanity and /recover/partial-key (single-run + Multi-Pair) report identical max workers on the same session
import assert from 'node:assert/strict'
import React, { act } from 'react'
import { setupHappyDomEnv } from './test-dom-env'

const renderSessionParity = async (label: string, opts: { cores: number; width: number; coarse: boolean; expectedMax: number }): Promise<void> => {
  const dom = setupHappyDomEnv({ width: opts.width, height: 900 })
  const prevFetch = globalThis.fetch
  const prevSelf = Reflect.get(globalThis, 'self')
  const prevHwDesc = Object.getOwnPropertyDescriptor(globalThis.navigator, 'hardwareConcurrency')
  Reflect.set(globalThis, 'self', dom.win)
  Reflect.set(globalThis, 'fetch', async () => new Response('{}', { status: 503 }))
  Object.defineProperty(dom.win.navigator, 'hardwareConcurrency', { configurable: true, get: () => opts.cores })
  Object.defineProperty(globalThis.navigator, 'hardwareConcurrency', { configurable: true, get: () => opts.cores })
  Object.defineProperty(dom.win, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ matches: query.includes('coarse') ? opts.coarse : false, media: query, addEventListener: () => {}, removeEventListener: () => {} }),
  })
  Reflect.set(globalThis, 'matchMedia', dom.win.matchMedia)

  const [{ createRoot }, { VanitySearchHeader }, { PartialKeyRecoveryRouteClient }] = await Promise.all([
    import('react-dom/client'),
    import('../components/vault/vanity-search-header'),
    import('../components/vault/partial-key-recovery/partial-key-recovery-route-client'),
  ])

  const vanityHost = document.createElement('div')
  const pkrHost = document.createElement('div')
  document.body.appendChild(vanityHost)
  document.body.appendChild(pkrHost)
  const vanityRoot = createRoot(vanityHost)
  const pkrRoot = createRoot(pkrHost)

  try {
    await act(async () => {
      vanityRoot.render(
        <VanitySearchHeader
          chainMode="evm"
          onChangeChainMode={() => {}}
          workerCount={4}
          onChangeWorkerCount={() => {}}
          vanitySyncState="synced"
          onSyncMongo={() => {}}
          status="idle"
          bulkProgress={null}
          measuredSpeed={50000}
          isBenchmarking={false}
          onRunBenchmark={() => {}}
          onResetCounters={() => {}}
          onResetNewPattern={() => {}}
        />,
      )
      pkrRoot.render(<PartialKeyRecoveryRouteClient />)
    })

    const vanitySlider = vanityHost.querySelector('input[aria-label="Global worker count slider"]')
    const pkrSingleInput = pkrHost.querySelector('input[aria-label="Single run workers"]')
    const pkrMultiInput = pkrHost.querySelector('input[aria-label="Pair #1 workers"]')

    assert.ok(vanitySlider instanceof HTMLInputElement, `${label}: Vanity slider missing`)
    assert.ok(pkrSingleInput instanceof HTMLInputElement, `${label}: PKR single-run worker input missing`)
    assert.ok(pkrMultiInput instanceof HTMLInputElement, `${label}: PKR Multi-Pair worker input missing`)

    const vanityMax = Number(vanitySlider.getAttribute('max'))
    const pkrSingleMax = Number(pkrSingleInput.getAttribute('max'))
    const pkrMultiMax = Number(pkrMultiInput.getAttribute('max'))

    assert.equal(vanityMax, opts.expectedMax, `${label}: Vanity max mismatch`)
    assert.equal(pkrSingleMax, vanityMax, `${label}: PKR single-run max (${pkrSingleMax}) must equal Vanity max (${vanityMax})`)
    assert.equal(pkrMultiMax, vanityMax, `${label}: PKR Multi-Pair max (${pkrMultiMax}) must equal Vanity max (${vanityMax})`)
    assert.ok(pkrHost.textContent?.includes(`Budget: ${vanityMax}w`), `${label}: Multi-Pair header must show Budget: ${vanityMax}w`)
    console.log(`PASS ${label}: Vanity max=${vanityMax}, PKR single max=${pkrSingleMax}, PKR Multi-Pair max=${pkrMultiMax} (Budget: ${vanityMax}w)`)
  } finally {
    globalThis.fetch = prevFetch
    Reflect.set(globalThis, 'self', prevSelf)
    if (prevHwDesc) Object.defineProperty(globalThis.navigator, 'hardwareConcurrency', prevHwDesc)
    await act(async () => {
      vanityRoot.unmount()
      pkrRoot.unmount()
    })
    vanityHost.remove()
    pkrHost.remove()
    dom.cleanup()
  }
}

const run = async (): Promise<void> => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  const { getVanitySessionWorkerCap } = await import('../lib/vanity-perf-mode')
  const { getDefaultWorkerBudget } = await import('../lib/partial-key-recovery/multi-job/multi-job-types')

  const ssrVanity = getVanitySessionWorkerCap()
  const ssrBudget = getDefaultWorkerBudget()
  assert.equal(ssrVanity.cap, 8)
  assert.equal(ssrBudget, ssrVanity.cap)
  console.log(`PASS SSR fallback: Vanity cap=${ssrVanity.cap}, PKR getDefaultWorkerBudget()=${ssrBudget}`)

  await renderSessionParity('desktop 2-core', { cores: 2, width: 1280, coarse: false, expectedMax: 8 })
  await renderSessionParity('desktop 8-core', { cores: 8, width: 1280, coarse: false, expectedMax: 8 })
  await renderSessionParity('mobile 8-core coarse', { cores: 8, width: 390, coarse: true, expectedMax: 6 })
  console.log('\nALL VANITY/PKR WORKER PARITY TESTS PASSED')
}

void run()
