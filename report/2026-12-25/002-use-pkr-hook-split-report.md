2026-12-25T02-36-40Z
# Split `components/vault/use-partial-key-recovery.ts` Below 200 Lines (`v0.1.40`)

## What changed
1. Extracted pure hook launch and runtime-state helpers into `lib/partial-key-recovery/launch-wiring.ts` (`176` lines):
   - `HookRunState`, `createInitialHookRunState`, `sumNumberArray`, `buildLaunchRunPlan`, and `executeHookRecoveryLaunch`.
   - Consolidates the hook's per-run metrics/offsets refs into a single `HookRunState` object and wraps `buildLaunchRunPlan` + `startPartialKeyRecoveryPool` callback wiring (`onProgress`, `onBsgsProgress`, `onKangarooProgress`, `onFinished`, `onError`) with identical behavior and error/throttle semantics (`UI_PROGRESS_INTERVAL_MS = 250`).
2. Extracted pure resume lookup, target-check, snapshot assembly, DOM focus, and history-run planner helpers into `lib/partial-key-recovery/resume-wiring.ts` (`199` lines):
   - `computePkrTargetChecks`, `findActiveResumeRecord`, `doesResumeSignatureMatch`, `buildHookSnapshotRecord`, `focusDomElement`, and `planHistoryRunLoad`.
3. Refactored `components/vault/use-partial-key-recovery.ts` from `317` down to `188` total lines while keeping `UsePartialKeyRecoveryOptions` and the exact return object shape and runtime behavior identical (no logic change; zero `any`, `@ts-ignore`, or type casts).
4. Bumped `package.json` `"version"` from `"0.1.39"` to `"0.1.40"`.

## Reused
- `lib/partial-key-recovery/{index,history-builder,history-grouping,history-storage,pool,sharding,storage,target-normalizer,estimates,template-sync}.ts`
- `lib/partial-key-recovery/multi-job-types.ts` (`resolveSingleRunWorkerLimits`)
- `lib/time-vn.ts` (`nowVietnamIsoString`)

## Changed
- `components/vault/use-partial-key-recovery.ts` (`317 -> 188` lines)
- `package.json` (`"0.1.39"` -> `"0.1.40"`)
- `STATE.md`, `ARCHITECTURE.md`

## New
- `lib/partial-key-recovery/launch-wiring.ts` (`176` lines)
- `lib/partial-key-recovery/resume-wiring.ts` (`199` lines)
- `report/2026-12-25/002-use-pkr-hook-split-report.md`

## Literal evidence
### Before / after line counts & boundary check
```
Before:
  317 components/vault/use-partial-key-recovery.ts

After:
  188 components/vault/use-partial-key-recovery.ts
  176 lib/partial-key-recovery/launch-wiring.ts
  199 lib/partial-key-recovery/resume-wiring.ts
  563 total
EXIT_BOUNDARY:1
```

### Existing PKR test suite output
```
=== scripts/test-partial-key-recovery.ts === EXIT:0 (8/8 cases)
=== scripts/test-partial-key-recovery-worker.ts === EXIT:0 (6/6 cases)
=== scripts/test-partial-key-recovery-history.tsx === ALL PKR HISTORY TESTS PASSED EXIT:0 (8/8 cases)
=== scripts/test-pkr-multi-client-blocks.ts === ALL MULTI-CLIENT BLOCK POOL TESTS PASSED EXIT:0
=== scripts/test-pkr-multi-job.ts === ALL PKR MULTI-JOB COORDINATOR TESTS PASSED EXIT:0
=== scripts/test-pkr-multi-pair-ui.tsx === ALL MULTI-PAIR UI TESTS PASSED EXIT:0
=== scripts/test-pkr-perf-and-offsets.ts === PASS cases 1..5 EXIT:0
=== scripts/test-pkr-target-normalizer.ts === ALL PKR TARGET NORMALIZER TESTS PASSED EXIT:0
=== scripts/test-pkr-two-client-resume.ts === ALL TWO-CLIENT RESUME TESTS PASSED EXIT:0
=== scripts/test-pkr-vanity-worker-parity.tsx === ALL VANITY/PKR WORKER PARITY TESTS PASSED EXIT:0
=== scripts/test-pkr-worker-sample-log.tsx === ALL WORKER SAMPLE LOG TESTS PASSED EXIT:0
=== scripts/test-partial-key-recovery-ui.tsx ===
PASS case 1..3; pre-existing fail line 90: AssertionError [ERR_ASSERTION]: Panel syncs live with Vanity worker count ('2 cores · 2 shards') EXIT:1
```

### Typecheck, Lint, Build & Dev Server Check
```
$ timeout 180 bun x tsc --noEmit --pretty false
EXIT_TYPECHECK:0

$ timeout 180 npm run lint
EXIT_LINT:0

$ timeout 240 npm run build
 ✓ Compiled successfully in 77s
 ✓ Generating static pages (44/44)
EXIT_BUILD:0

$ rm -rf .next -> NEXT_CLEARED:0 -> restart_dev_server -> Dev server restarted successfully
/api/version -> HTTP:200 {"version":"0.1.40","sha":"dev","buildId":"0.1.40-dev-20261225T023639Z","buildTime":"2026-12-25T02:36:39.506Z"}
/api/health -> HTTP:200 | /login -> HTTP:200 | /recover/partial-key -> HTTP:302 | /recover/vanity -> HTTP:302
```

### SHA-256 Checksums & Git Status
- `git diff --stat`: `warning: Not a git repository.` (exit `129`).
```
0670bcabe3dd8d34b23cee9668babe702f17e398c78a5d5a8cb07bb390ef19c6  components/vault/use-partial-key-recovery.ts
b90e35d895dde53061ac682c38a73095510c19319328ed0d4d92af6554f1c8c3  lib/partial-key-recovery/launch-wiring.ts
d0ab9d82264d915c40f6802ca8d37b69540a6d26ca01c1a1151c143985c84794  lib/partial-key-recovery/resume-wiring.ts
9d83648de778ec189409902705663fc2a67f63a426aa9a201b120dbfc90f0d9b  package.json
```

## Problems
- Pre-existing unrelated assertion at `scripts/test-partial-key-recovery-ui.tsx:90` (`'2 cores · 2 shards'` removed when `PartialKeyWorkerControl` replaced the old readout) continues to exit `1`; untouched per strict scope.
- Workspace is not a git repository (`git diff --stat` exits `129`), and `MONGODB_URI` is unset locally so live DB tests remain skipped.

## Noticed
1. `lib/partial-key-recovery/resume-wiring.ts` sits at `199` lines (1 line below the 200-line cap) and `launch-wiring.ts` contains a few multi-parameter type lines exceeding 140 chars (`ExecuteHookLaunchArgs`).
2. `scripts/test-partial-key-recovery-ui.tsx` line 90 has not yet been updated to assert against `PartialKeyWorkerControl` (`aria-label="Single run workers"`), unlike `scripts/test-pkr-vanity-worker-parity.tsx` which covers the active control.
3. Several other legacy `store/` and `components/vault/` files listed in `STATE.md` remain over 200 code lines (`store/wallets.ts`, `vault-list.tsx`, `storage-management-panel.tsx`).

## Next step
- Update `scripts/test-partial-key-recovery-ui.tsx:90` in a targeted test-maintenance pass, run live MongoDB checks when `MONGODB_URI` & `MONGODB_DB` are configured, and continue reducing remaining oversized modules in `STATE.md`.
