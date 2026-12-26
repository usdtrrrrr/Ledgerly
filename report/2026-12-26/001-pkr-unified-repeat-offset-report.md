2026-12-26T03-34-13Z
# PKR Unified Coordinator (Pair #1), Optional `maxRepeat` Filter & Wrap-Around Start Offset (`v0.1.44`)

## What Changed
1. **Unified single-run & Multi-Pair coordinator (`store/partial-key-coordinator.ts`, `lib/partial-key-recovery/multi-job/multi-job-coordinator.ts`, `lib/partial-key-recovery/pair1-handlers.ts`, `components/vault/use-partial-key-recovery.ts`, `components/vault/use-partial-key-recovery-history.ts`)**
   - Removed the duplicate `poolRef` / `startPartialKeyRecoveryPool` pool inside `use-partial-key-recovery.ts`.
   - Single-run now starts, pauses, resumes, and stops exclusively as Pair #1 (`SINGLE_RUN_PAIR_ID = 'pkr-pair-initial-1'`) on the single shared `createMultiJobCoordinator` instance inside `usePartialKeyCoordinatorStore`.
   - Added dynamic `enqueueJob`, `updateBudget`, `getJobShards`, `'paused'` status handling, `onBsgsProgress` / `onKangarooProgress` / `onJobStart` forwarding, and fixed a pre-existing undefined `rate` reference inside `onProgress` in `multi-job-coordinator.ts`.
   - Added `registerHistoryListener` and `sharedHistory` so checkpoints emitted from Pair #1 and Multi-Pair Queue cards merge immediately into the shared Run History & Checkpoints panel.
   - Extracted `lib/partial-key-recovery/pair1-handlers.ts` (`165` lines) so `use-partial-key-recovery.ts` sits at `197` lines (`<= 200`).
2. **Optional `maxRepeat` filter (`1`–`4`, default off)**
   - Exported `hasExcessiveHexRepeat` from `lib/vanity-exclusions.ts` (`178` lines) and added `lib/partial-key-recovery/repeat-filter.ts` (`76` lines) providing `PkrMaxRepeat`, `PKR_MAX_REPEAT_VALUES`, `normalizePkrMaxRepeat`, `doesBlankFillExceedMaxRepeat`, and zero-alloc `indexExceedsMaxRepeat`.
   - Integrated `maxRepeat` pre-check in `lib/partial-key-recovery/engines/linear/batch-stepper.ts` (`194` lines) over blank-position chars only before materializing the private key / deriving Keccak-256. When `maxRepeat` is `null` (off), execution takes a separate unbranching loop with zero repeat-check overhead; `verifyMatchAt` never discards a confirmed target match by repeat count.
   - Added `Off | 1 | 2 | 3 | 4` selector next to Granularity in `components/vault/partial-key-recovery-stats.tsx` (`89` lines) with the warning: `"Assumes the real key has no run of more than {N} identical hex chars in blank positions."`
3. **Start-offset control with wrap-around sharding (single-run + Multi-Pair cards)**
   - Extended `lib/partial-key-recovery/sharding.ts` (`155` lines) with `PhysicalIndexSlice`, `normalizeStartOffset`, `computeStartOffsetFromPercent`, `computePercentFromStartOffset`, `mapLogicalToPhysicalIndex`, and `mapLogicalSliceToPhysical`.
   - Extended `lib/partial-key-recovery/cursor.ts` (`73` lines) with `getNextPhysicalKeyIndex(cursor, wrapOffset, totalCombinations)`.
   - Added `lib/partial-key-recovery/engines/linear/step-logical.ts` (`55` lines) to run wrapped logical slices over 1 or 2 contiguous physical slices with zero modulo overhead when `shift === 0n`.
   - Kept checkpoint and history formats backwards compatible (`wrapStartOffset` / `maxRepeat` optional and omitted when default `'0'` / `null`).
   - Added reusable `components/vault/partial-key-start-offset-control.tsx` (`147` lines) with `Start` / `Middle` / `End` quick buttons, `%` / `#` numeric mode toggle, and note `"This does not change the odds, only which part is searched first."` Mounted on both `partial-key-recovery-panel.tsx` (`177` lines) and `partial-key-multi-pair-card.tsx` (`143` lines).
4. **Version bump & module-size cleanup**
   - Bumped `package.json` patch version `0.1.43 -> 0.1.44`.
   - Trimmed `batch-stepper.ts` (`205 -> 194`), `pool.ts` (`215 -> 189`), `multi-job-coordinator.ts` (`202 -> 196`), `resume-wiring.ts` (`203 -> 187`), `use-partial-key-recovery.ts` (`242 -> 197`), and `partial-key-recovery-panel.tsx` (`201 -> 177`) so all modified modules stay strictly `<= 200` total lines.

## File Counts (`wc -l`)
```
   178 lib/vanity-exclusions.ts
    76 lib/partial-key-recovery/repeat-filter.ts
   155 lib/partial-key-recovery/sharding.ts
    73 lib/partial-key-recovery/cursor.ts
   113 lib/partial-key-recovery/worker-types.ts
   194 lib/partial-key-recovery/engines/linear/batch-stepper.ts
    55 lib/partial-key-recovery/engines/linear/step-logical.ts
   113 lib/partial-key-recovery/engines/linear/worker-runner.ts
   151 lib/partial-key-recovery/engines/linear/worker.ts
   189 lib/partial-key-recovery/pool.ts
   164 lib/partial-key-recovery/multi-job/multi-job-types.ts
   196 lib/partial-key-recovery/multi-job/multi-job-coordinator.ts
    68 lib/partial-key-recovery/history/history-types.ts
    71 lib/partial-key-recovery/history/history-builder.ts
   151 lib/partial-key-recovery/history/history-sanitize.ts
   187 lib/partial-key-recovery/resume-wiring.ts
   165 lib/partial-key-recovery/pair1-handlers.ts
   197 store/partial-key-coordinator.ts
   197 components/vault/use-partial-key-recovery.ts
   160 components/vault/use-partial-key-recovery-history.ts
    72 components/vault/use-partial-key-multi-jobs.ts
   147 components/vault/partial-key-start-offset-control.tsx
    89 components/vault/partial-key-recovery-stats.tsx
   143 components/vault/partial-key-multi-pair-card.tsx
   112 components/vault/partial-key-multi-pair-panel.tsx
   177 components/vault/partial-key-recovery-panel.tsx
   311 scripts/test-pkr-unified-repeat-offset.tsx
   123 scripts/test-pkr-combined-coordinator.ts
```

## Verification Output
### Tests
```
$ bun run scripts/test-pkr-unified-repeat-offset.tsx
PASS unified coordinator: single-run (Pair #1) + multi-pair share budget <= 4 and history
PASS maxRepeat correctness (nibble+byte n=1..4, planted '0000' hit when off) & warmed perf (off=75.5ms, on4=27.3ms)
PASS wrap-around sharding no-gap/no-dup + Start/Middle/End UI + maxRepeat warning UI
ALL PKR UNIFIED / MAX-REPEAT / START-OFFSET TESTS PASSED
EXIT_UNIFIED:0

$ bun run scripts/test-pkr-combined-coordinator.ts
PASS single-run panel synchronizes with Pair #1 in unified coordinator store
PASS combined worker budget enforced: 2 running (2w+2w=4w) and 1 queued under 4w budget
PASS freed worker budget auto-promotes queued pair to running
PASS shared checkpoints & history records stored for Pair #1 and Multi-Pair Queue
ALL COMBINED COORDINATOR & SHARED BUDGET TESTS PASSED
EXIT_RETEST:0

$ bun run scripts/test-pkr-multi-job.ts
ALL PKR MULTI-JOB COORDINATOR TESTS PASSED

$ bun run scripts/test-pkr-multi-pair-ui.tsx
ALL MULTI-PAIR UI TESTS PASSED

$ bun run scripts/test-pkr-vanity-worker-parity.tsx
ALL VANITY/PKR WORKER PARITY TESTS PASSED

$ bun run scripts/test-partial-key-recovery.ts
PASS cases 1-8

$ bun run scripts/test-partial-key-recovery-worker.ts
PASS cases 1-6

$ bun run scripts/test-partial-key-recovery-history.tsx
ALL PKR HISTORY TESTS PASSED

$ bun run scripts/test-partial-key-recovery-ui.tsx
PASS cases 1-4
EXIT_UI:0

$ bun run scripts/test-vanity-exclusions.ts
ALL VANITY EXCLUSION TESTS PASSED
```

### Typecheck, Lint & Build
```
$ timeout 180 bun x tsc --noEmit --pretty false
EXIT_TSC:0

$ timeout 180 npm run lint
> ledgerly@0.1.44 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0

compile_applet: Build succeeded - the applet is compiled
lint_applet: Linting completed successfully
```

### Live Dev Server Check (after `rm -rf .next` + restart)
```
VERSION_HTTP:200 {"version":"0.1.44","sha":"dev","buildId":"0.1.44-dev-20261226T033409Z","buildTime":"2026-12-26T03:34:09.861Z"}
LOGIN_HTTP:200
```

## Checksums (`sha256sum`)
```
7b4155add147a426407eeaaa1ceaa7913900d0010feeba8a5cc1cdcc6602fa7d  lib/vanity-exclusions.ts
dc8a393a83ff13b78c93ea06c94690c8e1dd8db272de4809a50d701397aad4eb  lib/partial-key-recovery/repeat-filter.ts
bdc0059d6c3ce18236229f009a4f12234f33db55010fa26b425829090f6f1a1f  lib/partial-key-recovery/sharding.ts
4eb76b10d4f7d318601b579abfea0755fdf5e2a081b2305bb3e9593e8d39ed34  lib/partial-key-recovery/cursor.ts
6671d4257380ce0c92226f7b04cc9fb1268736bfc48f15d6ac3f308d6a9fb8aa  lib/partial-key-recovery/worker-types.ts
be3824e31c0ca7a10bbe70a1ca9690efde5d0591b4f51c24d0c92675bb1acd64  lib/partial-key-recovery/engines/linear/batch-stepper.ts
bb561862763d5fde20635a8eeb0a6b71a1c0a4eca8a7d12246fdcf9a5add0e15  lib/partial-key-recovery/engines/linear/step-logical.ts
6066bcfc910301499e70aa5ae313fa6678ce9bd3e833641a576d6530dc9f430e  lib/partial-key-recovery/engines/linear/worker-runner.ts
8f12d41e755e676061f917f3564c541b5f191b3abad10f4f693e760ec46a43dc  lib/partial-key-recovery/engines/linear/worker.ts
ee5b4d48321f84edde293cce1c68dd4e66105780cb0a9ec26070936e69cd4834  lib/partial-key-recovery/pool.ts
a5bb0a49631799601416ccece494f31f0ce5a80a0eef0242037ad5c8972113e8  lib/partial-key-recovery/multi-job/multi-job-types.ts
e8e0294197c39b36ad61f8169935a5578b06519877ac439871348504fb19c4a8  lib/partial-key-recovery/multi-job/multi-job-coordinator.ts
f4f7bcfaabffea03421e06a71c9961948520f350feb8db3685011665a8b67f34  lib/partial-key-recovery/index.ts
8f72b6e115b0eff6d0fbd52a32434b8fb3dbba96411caf1c30865f564fc29ca2  lib/partial-key-recovery/history/history-types.ts
1903fc6a440df40649c11c7f57150c346a66d087c099a281045f522b6cdf1793  lib/partial-key-recovery/history/history-builder.ts
d3e322e75ff64769d5f0fafa61e53bcab6a6541d723640559e00f4f16d2bcaa6  lib/partial-key-recovery/history/history-sanitize.ts
3f9ec702cb9a105843f8c52fa2ea0d33aac33a898fa07e397e2f5c5db7fb3179  lib/partial-key-recovery/resume-wiring.ts
87e924aca2045c250dc82b710c9d17b1d139d6e549efc1995ea139fd07f628e5  lib/partial-key-recovery/pair1-handlers.ts
8166c14487fb3d340ddb82ce5b75b9b374dacb289630205167a3ff2f71f91201  store/partial-key-coordinator.ts
408cd50fe3b748076170ba09cd286f8c65f26f1b124b69d2cf9ba7b2de9e75ba  components/vault/use-partial-key-recovery.ts
c3d876334ab903810599b8030fc12b243beecc55e3bdd32d497332e344b4ec1c  components/vault/use-partial-key-recovery-history.ts
f15263053d6b5f55c4f1930f4fec538db80ba375b1eb54eb7c500dee6e88290d  components/vault/use-partial-key-multi-jobs.ts
ea460b7cc3af9ebee071136b438c8e40ba486d1b5652b59dde8e0b429a941329  components/vault/partial-key-start-offset-control.tsx
8642d8410d82974125c1e1c3a8299d2d03f9f1eb0194556ef2b7887f781fcdef  components/vault/partial-key-recovery-stats.tsx
8f4aa1711bd355de7793208c6c762e5ad40e00a3974fadaa855af503618cb9ae  components/vault/partial-key-multi-pair-card.tsx
7db1f8cc0a0af155e3bb6f9559e3425b3604402d74971b46f76f69461150ccf7  components/vault/partial-key-multi-pair-panel.tsx
b0c07772d5d4bb513059b49a6826eaaa0f50956b682da224bf8bf4844d7be7a3  components/vault/partial-key-recovery-panel.tsx
1e2f76c3996fbb9c57da357f435bd6b0d849c4b39c6de1c98491874d17708fbd  scripts/test-pkr-unified-repeat-offset.tsx
fecd68cade3ab4f1d7b31f9c68e617841b932a78cad57b3a727f2747eb500e4f  scripts/test-pkr-combined-coordinator.ts
```

## Remaining Gaps / Limitations
- Checking whether an arbitrary skipped candidate's derived address coincidentally matches a target requires full secp256k1 + Keccak-256 derivation; therefore `maxRepeat` can only skip *before* derivation by assuming the real key has no repeat run > N (explicitly warned in UI). `verifyMatchAt` never discards confirmed target matches, and the `maxRepeat = null` (default off) path executes without repeat checks.
- `MONGODB_URI` is unset in this sandbox, so live MongoDB round-trip tests remain skipped.
- `/app/applet` is not a git repository (`git status` / `git diff --stat` unavailable).
- `lib/partial-key-recovery/index.ts` is a barrel re-export file (`271` lines); all non-barrel modified/created modules and components sit strictly `<= 200` lines.
