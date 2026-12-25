2026-12-25T02-57-43Z
# Multi-Pair Idle Start Enabled vs Disabled Visual Distinction (`v0.1.41`)

## What changed
1. Updated `components/vault/partial-key-multi-pair-card.tsx` (`149` lines, under `150`-line cap):
   - Replaced uniform slate idle Start styling with two distinct hover/focus-invariant variants built on `START_BASE` (`focus:outline-none focus-visible:outline-none`):
     - Enabled (`canStart = parsed.isValid && targetCheck.ok`): `IDLE_START_ENABLED` (`border-sky-400 bg-sky-500 text-slate-950 cursor-pointer`) — bright and clearly clickable, matching `Start all`.
     - Disabled (`!canStart`): `IDLE_START_DISABLED` (`border-slate-800 bg-slate-900/60 text-slate-500 opacity-50 cursor-not-allowed`) — clearly dimmed and non-clickable.
   - Zero `hover:` or `focus:` color/border/ring/opacity classes in either state; `Stop` styling during `running`/`queued` states remains unchanged.
2. Extended `scripts/test-pkr-multi-pair-ui.tsx` to assert:
   - Default valid idle pairs share identical bright `IDLE_START_ENABLED` styling with zero `hover:`/`focus:` shift (including dispatched `mouseover`, `mouseenter`, `focus`, `mouseleave`, `blur` events).
   - Both invalid template and invalid target produce the dimmed `IDLE_START_DISABLED` class (`bg-slate-900/60 text-slate-500 opacity-50 cursor-not-allowed`), hover/focus invariant, and distinct from enabled (`bg-sky-500 text-slate-950 cursor-pointer`).
3. Bumped `package.json` `"version"` from `"0.1.40"` to `"0.1.41"`.

## Reused
- `components/vault/partial-key-multi-pair-card.tsx`
- `scripts/test-pkr-multi-pair-ui.tsx`

## Changed
- `components/vault/partial-key-multi-pair-card.tsx` (`149` lines)
- `scripts/test-pkr-multi-pair-ui.tsx`
- `package.json` (`"0.1.40"` -> `"0.1.41"`)
- `STATE.md`, `ARCHITECTURE.md`

## New
- `report/2026-12-25/003-multipair-start-enabled-disabled-report.md`

## Literal evidence
### Component line count & render test output
```
$ wc -l components/vault/partial-key-multi-pair-card.tsx
149 components/vault/partial-key-multi-pair-card.tsx

$ npx tsx scripts/test-pkr-multi-pair-ui.tsx
PASS 3-pair add/remove renumbering: [#1,#2,#3] -> rm #2 -> [#1,#2] -> add -> [#1,#2,#3]
PASS idle Start button (enabled): identical across idle pairs, bright with zero hover/focus shift
PASS per-pair worker control: defaults to hardwareConcurrency-1 (4), accepts 2w
PASS enabled vs disabled idle Start: bright bg-sky-500/cursor-pointer vs dimmed opacity-50/cursor-not-allowed, zero hover/focus change
PASS 3-pair run (budget=4w, 2w each): #1 running (2w), #2 running (2w), #3 queued with distinct styles
PASS stop all: all 3 pairs transitioned to stopped

ALL MULTI-PAIR UI TESTS PASSED
EXIT_MPUI:0

$ npx tsx scripts/test-pkr-multi-job.ts -> ALL PKR MULTI-JOB COORDINATOR TESTS PASSED (EXIT_MJ:0)
$ npx tsx scripts/test-pkr-vanity-worker-parity.tsx -> ALL VANITY/PKR WORKER PARITY TESTS PASSED (EXIT_PARITY:0)
```

### Typecheck, Lint & Build
```
$ timeout 180 bun x tsc --noEmit --pretty false
EXIT_TYPECHECK:0

$ timeout 180 npm run lint
EXIT_LINT:0

$ timeout 240 npm run build
 ✓ Compiled successfully in 70s
 ✓ Generating static pages (44/44)
EXIT_BUILD:0
```

### SHA-256 Checksums & Git Status
- `git diff --stat`: `warning: Not a git repository.` (exit `129`).
```
7627bc7a883370075a4334ad2886fb4e57d356491b216c171598f5887899422b  components/vault/partial-key-multi-pair-card.tsx
6037d0b61b85e8344f11534bce7076c2215f3a7f0f12cde94e245b936fda5961  scripts/test-pkr-multi-pair-ui.tsx
001be52b2b2246f8592427106b6a57f4fcc139acbd6a9073cfeb6e576a93c9d2  package.json
```

## Problems
- Workspace has no `.git` repository (`git diff --stat` exits `129`), and `MONGODB_URI` is unset locally so live DB tests remain skipped.

## Noticed
1. `components/vault/partial-key-multi-pair-card.tsx` sits at `149` lines (1 line below the 150-line component limit); extracting `validateMultiPairTarget` to a pure helper would create extra headroom if another card feature is added later.
2. `PartialKeyMultiPairPanel`'s header `Start all` button uses `hover:bg-sky-400` in contrast to the pair card's hover-static `Start` button; kept untouched per strict scope.
3. Pre-existing unrelated assertion at `scripts/test-partial-key-recovery-ui.tsx:90` still expects the removed `'2 cores · 2 shards'` string.

## Next step
- Clean `.next`, restart dev server for live `v0.1.41` verification, run final `compile_applet` + `lint_applet` check, and address remaining legacy component line-count items in `STATE.md`.
