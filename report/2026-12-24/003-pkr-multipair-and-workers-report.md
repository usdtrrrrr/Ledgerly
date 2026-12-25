2026-12-24T10-36-59Z
# Multi-Pair Queue Renumbering, Steady Idle Start Button, and PKR Worker-Count Control

## What changed
- **Multi-Pair Queue pair numbering & idle Start button (`v0.1.36` -> `0.1.38`)**:
  - Added `renumberPairs()` in `components/vault/use-partial-key-multi-jobs.ts` so labels always match array indices (`Pair #1`, `Pair #2`, ...) on init, add, and remove.
  - Passed `index={idx}` into `components/vault/partial-key-multi-pair-card.tsx` (trimmed to **148** lines, `<= 150` cap) so displayed labels and `aria-label`s stay synchronized.
  - Replaced idle Start button class with a hover/focus-invariant style (`IDLE_START_CLASS`: zero `hover:*` / `focus:*` / `focus-visible:*` color or ring changes); distinct sky/amber borders & badges highlight `running` / `queued` states.
- **PKR Worker-count control & root-cause fix (`v0.1.37` -> `0.1.38`)**:
  - **Root causes of always running 1 worker**:
    1. Sandbox has `nproc = 2` (`navigator.hardwareConcurrency === 2`), and `getDefaultWorkerBudget()` returns `Math.max(1, hardwareConcurrency - 1)` = `1` (also falls back to `2 -> 1` during SSR when `navigator` is undefined).
    2. Neither single-run (`PartialKeyRecoveryPanel` only rendered a read-only `"Vanity Core Sync"` banner) nor Multi-Pair (`MultiPairDraft` / `MultiJobDefinition` had no `workerCount` field) provided a worker-count control.
    3. `multi-job-coordinator.ts` ignored per-job worker counts and divided `free / queue.length`, silently shrinking jobs to `1` worker.
    4. `partial-key-recovery-route-client.tsx` did not pass `hardwareConcurrency` to `PartialKeyMultiPairPanel`.
  - Added reusable `components/vault/partial-key-worker-control.tsx` (**129** lines, 80–150 cap) clamped to `[1, hardwareConcurrency - 1]`.
  - Added `workerCount?: number` and `clampWorkerCount()` to `lib/partial-key-recovery/multi-job-types.ts` and updated `multi-job-coordinator.ts` (**197** lines) to honor explicit per-job worker counts and queue rather than silently shrinking to 1.
  - Preserved `savedShards` on `workerCount`-only edits; mid-run changes apply on next job start (no forced restart) in both single-run and Multi-Pair.

## Reused
- `lib/partial-key-recovery/multi-job-types.ts` (`getDefaultWorkerBudget`), `lib/partial-key-recovery/multi-job-coordinator.ts`, `lib/partial-key-recovery/pool.ts`, `components/vault/partial-key-multi-pair-card.tsx`, `components/vault/partial-key-multi-pair-panel.tsx`, `components/vault/use-partial-key-multi-jobs.ts`, `components/vault/use-partial-key-recovery.ts`, `components/vault/partial-key-recovery-panel.tsx`, `components/vault/partial-key-recovery-route-client.tsx`.

## Changed
- `lib/partial-key-recovery/multi-job-types.ts`, `lib/partial-key-recovery/multi-job-coordinator.ts`
- `components/vault/partial-key-multi-pair-card.tsx` (148 lines), `components/vault/partial-key-multi-pair-panel.tsx` (112 lines), `components/vault/use-partial-key-multi-jobs.ts` (184 lines)
- `components/vault/use-partial-key-recovery.ts`, `components/vault/partial-key-recovery-panel.tsx`, `components/vault/partial-key-recovery-route-client.tsx`
- `scripts/test-pkr-multi-job.ts`, `scripts/test-pkr-multi-pair-ui.tsx`
- `package.json` (`0.1.35` -> `0.1.38`)

## New
- `components/vault/partial-key-worker-control.tsx` (129 lines)
- `report/2026-12-24/003-pkr-multipair-and-workers-report.md`

## Literal evidence
- `bun scripts/test-pkr-multi-job.ts`: `EXIT_MJ:0` (`PASS explicit workerCount N-worker shard split: 3w+3w queued under 4w budget, shards [0..85, 85..170, 170..256]`).
- `bun scripts/test-pkr-multi-pair-ui.tsx`: `EXIT_UI:0` (`PASS 3-pair add/remove renumbering: [#1,#2,#3] -> rm #2 -> [#1,#2] -> add -> [#1,#2,#3]`, `PASS idle Start button styling: identical across all idle pairs with zero hover/focus shifts`, `PASS 3-pair run (budget=4w, 2w each): #1 running (2w), #2 running (2w), #3 queued with distinct styles`).
- `timeout 180 bun x tsc --noEmit --pretty false`: `EXIT_TYPECHECK:0`.
- `lint_applet`: passed across all 4 eslint runs (`app/...`, `components`, `lib`, `scripts`).
- `timeout 240 npm run build`: `EXIT_BUILD:0` (compiled in 65s, 44/44 static pages).

## Problems
- Earlier `tsc` and `npm run build` timed out while idle `next-server` held ~2.1 GB of 4 GB RAM; after container reset (3.99 GB free RAM), both passed cleanly.

## Noticed
1. `components/vault/use-partial-key-recovery.ts` remains over the 200-line cap (~316 lines).
2. `partial-key-recovery-panel.tsx` is near the 200-line cap (~191 lines).

## Next step
- Test multi-core worker scaling on a >2-core device where `hardwareConcurrency - 1 > 1`.
