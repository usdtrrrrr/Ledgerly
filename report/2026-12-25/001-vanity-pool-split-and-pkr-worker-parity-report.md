2026-12-25T02-15-28Z
# Vanity Pool Helper Split (<200 Lines) & PKR/Vanity Session Worker-Cap Parity (`v0.1.39`)

## What changed
1. **Extracted shared vanity pool helpers (`lib/vanity-pool-helpers.ts`, `170` lines)** so all four vanity pool/worker files sit strictly `<= 200` total lines with unchanged public exports and zero behavior change:
   - `lib/vanity-seed-worker.ts`: `201 -> 184` lines (moved `clonePatternStats`, `buildSeedCandidateSample`, `buildTargetGroupMetaFields`, `compilePoolExclusions`, `isVanityAddressExcluded`).
   - `lib/vanity-runner.ts`: `206 -> 174` lines (moved `resolvePoolExclusions`, `buildOneByOneQueueUnits`, `resolveMatchedSourceMeta`, `resolveMatchedLabels`, `buildTargetGroupMetaFields`).
   - `lib/vanity-pool.ts`: `214 -> 194` lines (moved `broadcastPatternUpdate`, `maybeEmitThrottledSample`, `mergeWorkerPatternStats`, `pickBestVanitySample`, `compilePoolExclusions`, `buildTargetGroupMetaFields`).
   - `lib/vanity-seed-pool.ts`: `217 -> 199` lines (moved `broadcastPatternUpdate`, `maybeEmitThrottledSample`, `mergeWorkerPatternStats`, `pickBestVanitySample`, `compilePoolExclusions`, `isVanityAddressExcluded`, `buildTargetGroupMetaFields`).
2. **Unified `/recover/partial-key` worker-count detection with Vanity (zero duplication)**:
   - **Root cause found**: `VanitySearchHeader` (`components/vault/vanity-search-header.tsx`) used `resolvePhoneWorkerCap(coarse, window.innerWidth, cores, MAX_VANITY_WORKERS)` from `lib/vanity-perf-mode.ts` (`cap = 8` on desktop regardless of 2-core browser/container reporting, `cap = Math.min(8, Math.max(1, cores - 2))` on mobile phone, SSR fallback `8`), whereas PKR (`components/vault/partial-key-recovery-route-client.tsx`, `lib/partial-key-recovery/multi-job-types.ts`, `components/vault/use-partial-key-recovery.ts`, `components/vault/use-partial-key-multi-jobs.ts`) computed `Math.max(1, hardwareConcurrency - 1)` with SSR fallback `2` (`2 - 1 = 1`!). On a 2-core host or SSR hydration, both single-run `maxWorkers` and Multi-Pair `budget` collapsed to **`1`**.
   - **Fix**: Added `getVanitySessionWorkerCap()` in `lib/vanity-perf-mode.ts` reusing `resolvePhoneWorkerCap` + `getDefaultWorkerCount()` (`MAX_VANITY_WORKERS = 8`), updated `VanitySearchHeader` to call `getVanitySessionWorkerCap()`, updated `getDefaultWorkerBudget()` (when `hardwareConcurrency === undefined`) and added `resolveSingleRunWorkerLimits()` in `lib/partial-key-recovery/multi-job-types.ts`, wired `PartialKeyRecoveryRouteClient`, `PartialKeyRecoveryPanel`, `usePartialKeyRecovery` (kept at `317` lines, zero growth), and `usePartialKeyMultiJobs` to use `getVanitySessionWorkerCap()` + `'resize'` listener while keeping explicit numeric `hardwareConcurrency` overrides intact for unit tests.
3. Bumped `package.json` `"version"` from `"0.1.38"` to `"0.1.39"`.

## Reused
- `lib/vanity-perf-mode.ts` (`resolvePhoneWorkerCap`), `lib/vanity.ts` (`getDefaultWorkerCount`, `MAX_VANITY_WORKERS`), `lib/vanity-exclusion-digest.ts`, `lib/vanity-exclusions.ts`, `lib/vanity-matcher.ts`, `components/vault/partial-key-worker-control.tsx`, `components/vault/vanity-search-header.tsx`.

## Changed
- `lib/vanity-seed-worker.ts`, `lib/vanity-runner.ts`, `lib/vanity-pool.ts`, `lib/vanity-seed-pool.ts`
- `lib/vanity-perf-mode.ts`, `lib/partial-key-recovery/multi-job-types.ts`
- `components/vault/vanity-search-header.tsx`, `components/vault/partial-key-recovery-route-client.tsx`, `components/vault/partial-key-recovery-panel.tsx`, `components/vault/use-partial-key-recovery.ts`, `components/vault/use-partial-key-multi-jobs.ts`, `components/vault/partial-key-worker-control.tsx`
- `package.json` (`0.1.38` -> `0.1.39`), `STATE.md`, `ARCHITECTURE.md`

## New
- `lib/vanity-pool-helpers.ts` (`170` lines)
- `scripts/test-pkr-vanity-worker-parity.tsx` (`104` lines)
- `report/2026-12-25/001-vanity-pool-split-and-pkr-worker-parity-report.md`

## Literal evidence
### Line counts & boundary check
```
  170 lib/vanity-pool-helpers.ts
  184 lib/vanity-seed-worker.ts
  174 lib/vanity-runner.ts
  194 lib/vanity-pool.ts
  199 lib/vanity-seed-pool.ts
  161 lib/vanity-perf-mode.ts
  122 lib/partial-key-recovery/multi-job-types.ts
  175 components/vault/vanity-search-header.tsx
   54 components/vault/partial-key-recovery-route-client.tsx
  194 components/vault/partial-key-recovery-panel.tsx
  317 components/vault/use-partial-key-recovery.ts
  198 components/vault/use-partial-key-multi-jobs.ts
  129 components/vault/partial-key-worker-control.tsx
  104 scripts/test-pkr-vanity-worker-parity.tsx
EXIT_BOUNDARY:1
```

### Parity test + Vanity/Exclusions/PKR suite
```
PASS SSR fallback: Vanity cap=8, PKR getDefaultWorkerBudget()=8
PASS desktop 2-core: Vanity max=8, PKR single max=8, PKR Multi-Pair max=8 (Budget: 8w)
PASS desktop 8-core: Vanity max=8, PKR single max=8, PKR Multi-Pair max=8 (Budget: 8w)
PASS mobile 8-core coarse: Vanity max=6, PKR single max=6, PKR Multi-Pair max=6 (Budget: 6w)
ALL VANITY/PKR WORKER PARITY TESTS PASSED
EXIT_PARITY:0
ALL VANITY EXCLUSION TESTS PASSED
EXIT_EXCL:0
ALL VANITY EXCLUSIONS WORKER & UI TESTS PASSED
EXIT_EXCL_W:0
PASS explicit workerCount N-worker shard split: 3w+3w queued under 4w budget, shards [0..85, 85..170, 170..256]
ALL PKR MULTI-JOB COORDINATOR TESTS PASSED
EXIT_MJ:0
PASS 3-pair add/remove renumbering: [#1,#2,#3] -> rm #2 -> [#1,#2] -> add -> [#1,#2,#3]
ALL MULTI-PAIR UI TESTS PASSED
EXIT_MPUI:0
ALL 3 SCENARIOS PASSED (test-vanity-stop.ts EXIT_STOP:0)
EXIT_PERF:0
scripts/test-vanity-seed.ts EXIT:0
scripts/test-vanity-stats.ts EXIT:0
scripts/test-vanity-worker-pipeline.ts EXIT:0
scripts/test-partial-key-recovery.ts EXIT:0
scripts/test-partial-key-recovery-worker.ts EXIT:0
scripts/test-partial-key-recovery-history.tsx EXIT:0
scripts/test-pkr-multi-client-blocks.ts EXIT:0
scripts/test-pkr-perf-and-offsets.ts EXIT:0
scripts/test-pkr-target-normalizer.ts EXIT:0
scripts/test-pkr-two-client-resume.ts EXIT:0
scripts/test-pkr-worker-sample-log.tsx EXIT:0
```

### Typecheck, Lint, Build & Dev Server Check
```
timeout 180 bun x tsc --noEmit --pretty false -> EXIT_TYPECHECK:0
timeout 180 npm run lint -> EXIT_LINT:0
timeout 240 npm run build -> ✓ Compiled successfully in 76s | ✓ Generating static pages (44/44) | EXIT_BUILD:0
rm -rf .next -> NEXT_CLEARED:0
restart_dev_server -> Dev server restarted successfully
/api/version -> {"version":"0.1.39","sha":"dev","buildId":"0.1.39-dev-20261225T021440Z",...} API_VERSION_HTTP:200
API_HEALTH_HTTP:200 LOGIN_HTTP:200 PKR_HTTP:302 VANITY_HTTP:302
```

### SHA-256 Checksums & Git Status
- `git diff --stat`: `warning: Not a git repository.` (exit 129).
```
f2d62bd82022dea6dd16b622bcc1970a29f80eb3c4eb661160668f5a9df9ad8a  lib/vanity-pool-helpers.ts
3228aed23623b158c22dfd90a86701253bbb90563afa67a1e86bbd93bd9a61fe  lib/vanity-seed-worker.ts
0ad01ecf3e912d23f5e1f035f0f6ef332a3a4d75ba6d2eaf2e6464e15520b143  lib/vanity-runner.ts
19142fefc1b52a512ea42c93831599d8b8b1caf8710f267dff8f0bc19dcb2940  lib/vanity-pool.ts
a6efd61193d8ddff527be1aba231d3a974a61aac9f1425e808365e315e938269  lib/vanity-seed-pool.ts
98a852b1b215a3ae63c54a701a639748fcbe864cbf60c708c7d717a422c924e9  lib/vanity-perf-mode.ts
74e73d0f6b13ea2f9e56aa66f1123516fa7206eb251320f9d163e7b92e2d0734  lib/partial-key-recovery/multi-job-types.ts
12a7c503f6bb25391f7b85c9911f9a16489a14a48622bf2713f4fa1744536a23  components/vault/vanity-search-header.tsx
002402e6eaf2662281812733b3d526e751f22fd0c5b44c05949c16ab5ad5a73e  components/vault/partial-key-recovery-route-client.tsx
5c2614e85394448a85583e984b45fc4f38b6760ff52a277630dc73866d4c4b92  components/vault/partial-key-recovery-panel.tsx
50a6479e7879746bd8f6584f5e1aca32473bc10098d0c21219447538ed31cf0b  components/vault/use-partial-key-recovery.ts
fb4ccc94e63bdfe814bd029135f32df3324689a6f1d0b726cce9d52436f66a5b  components/vault/use-partial-key-multi-jobs.ts
a8f382e64972f4aa51c79f12a7df753358074b7b0174e17390991a65e8e4eea3  package.json
```

## Problems
- Pre-existing unrelated test failures noted earlier in legacy DOM scripts were not modified: `scripts/test-partial-key-recovery-ui.tsx` (line 90 expects old `'2 cores · 2 shards'` text removed when `PartialKeyWorkerControl` was introduced), `scripts/test-vanity-pattern-row-renders.tsx` (`0` rows), `scripts/test-vanity-patterns-ui-renders.tsx` (`0` cards), and JSX scripts missing `React` global (`test-vanity-20-verify.tsx`, `test-vanity-remove-20-limit.tsx`, `test-vanity-results-render.tsx`).
- Earlier `./node_modules/.bin/tsc` under Node hit 768 MB heap OOM / 1536 MB container reset; `bun x tsc --noEmit --pretty false` ran cleanly in ~15s (`EXIT_TYPECHECK:0`).
- Live MongoDB tests remain skipped (`MONGODB_URI` unset in this sandbox).

## Noticed
1. `components/vault/use-partial-key-recovery.ts` sits at `317` lines (over the 200-line cap) and can be split into pure resume/launch helpers in a future turn.
2. `app/recover/partial-key` SSR/mount parity with `VanitySearchHeader` could be further simplified by exposing `defaultWorkerCount` directly on a single React context if more worker-using routes are added later.

## Next step
- Run live MongoDB verification (`test-recovery-templates-auth.ts`, `test-recovery-blocks-claim.ts`) when `MONGODB_URI` & `MONGODB_DB` are configured, and continue `ROADMAP.md` "Now: protect what exists" items.
