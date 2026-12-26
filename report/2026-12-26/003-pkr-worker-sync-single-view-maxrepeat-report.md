2026-12-26T05-35-54Z
# PKR Pair #1 Worker-Count Sync, Single-View Collapsible Grid & `maxRepeat=2` Worker Activity Fix (`v0.1.49`)

## What changed
This combined `v0.1.48 -> v0.1.49` run completed three Partial Key Recovery fixes and verified them together against typecheck, lint, production build, and live server routes:

1. **Pair #1 default `workerCount` sync (`store/partial-key-coordinator.ts`)**
   - Previously Pair #1 initialized from `getVanitySessionWorkerCap().defaultWorkerCount` (`1` on 2-core Node at module load) and did not follow `setBudget()`, causing `scripts/test-pkr-multi-pair-ui.tsx:81` to fail (`'1' !== '4'`).
   - Pair #1 now initializes from `getVanitySessionWorkerCap().cap` via `mkPair1(wc)`, tracks `pair1WorkerCountCustom = false`, syncs automatically to `setBudget()` when not overridden (and clamps if custom), marks custom on explicit `updatePair(SINGLE_RUN_PAIR_ID, { workerCount })` or `syncPair1({ workerCount })`, and resets in `resetForTests()`.
   - `scripts/test-pkr-multi-pair-ui.tsx:81` now passes (`EXIT_MPUI:0`).

2. **`/recover/partial-key` single-view merge + collapsible `"Edit template"` grid**
   - Removed the duplicate top `<PartialKeyRecoveryPanel />` from `components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx` (`29` lines). `<PartialKeyMultiPairPanel />` is now the single view on `/recover/partial-key`, with Pair #1 already present on page load (no `"Add pair"` click required). `partial-key-recovery-panel.tsx` was left intact for existing unit tests (`test-partial-key-recovery-ui.tsx` and `test-bsgs-and-dlp-lab.tsx`).
   - Added reusable `components/vault/partial-key-recovery/partial-key-pair-template-section.tsx` (`91` lines), showing a compact summary (`"N known · M blank: pos list"`, reusing `formatBlankPositionsHeader`) with an `"Edit template"` / `"Hide template"` toggle (`aria-expanded`, `aria-controls`) that expands the existing `<PartialKeyRecoveryGrid ... compact />`.
   - Updated `components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx` (`143` lines) to use `PartialKeyPairTemplateSection` while keeping paste-to-fill, tap-to-toggle, and Start offset unchanged.
   - Added `scripts/test-pkr-single-view-collapse.tsx` (`98` lines) verifying single-view merge, collapsed summary, expanded reuse, re-collapse summary refresh, and Pair #1 `workerCount` sync (`EXIT_SVC:0`).

3. **`maxRepeat=2` per-worker card stuck `"warming"` / `0 tries` / missing samples**
   - **Root causes reproduced before fix**:
     - `lib/partial-key-recovery/engines/linear/worker.ts` and `worker-runner.ts` only added `res.stepsDone` to `testedCount` and dropped `res.skippedCount`, so when `maxRepeat=2` skipped every candidate in a leading slice (e.g., `0x00000000..`), `testedCount` and `ratePerSec` stayed `0`, leaving W1 stuck on `"warming"` / `0 tries` while other workers drove `Total Tested` up.
     - `lib/partial-key-recovery/engines/linear/batch-stepper.ts` only recorded `latestAddress`/`latestIndex` on `!isSafeBlock || i === chunkLen - 1`, so skipping `0x...ff` at a chunk boundary dropped the sample even after evaluating real candidates.
   - **Fix**:
     - Extracted `fillChunkSkipMask` into `lib/partial-key-recovery/repeat-filter.ts` (`94` lines) so `batch-stepper.ts` stays `199` lines (`<= 200`), pre-filters each chunk once, skips `stepAffineTableBatch` entirely when `validCount === 0`, keeps `stepsDone` and `skippedCount` separate (preserving `stepsDone + skippedCount === 512` in `test-pkr-unified-repeat-offset.tsx`), and captures at least one real sample per non-empty chunk via `chunkSampled`.
     - Updated `worker.ts` (`152` lines) and `worker-runner.ts` (`116` lines) to accumulate `skippedCount`, include `res.skippedCount` in `testedCount` / `ratePerSec`, and emit optional `skippedCount` on `'progress'`.
     - Added optional `skippedCount` to `worker-types.ts` (`114`), `worker-log-types.ts` (`110`), `worker-log.ts` (`199`, also leaving `'warming'` when `slot.skippedCount > 0 || slot.currentOffset > slot.shardStart`), and forwarded it through `pool.ts` (`189`), `multi-job/multi-job-types.ts` (`165`), `multi-job/multi-job-coordinator.ts` (`196`), `pair1-handlers.ts` (`168`), `launch-wiring.ts` (`177`), and `components/vault/use-partial-key-recovery-log.ts` (`164`).
     - Updated `components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx` (`144` lines) to compare `skippedCount` in `arePropsEqual` and render `Skipping repeats (N skipped)…` instead of `Waiting for sample…` when no sample has been recorded yet.
     - Added `scripts/test-pkr-max-repeat-worker-log.tsx` (`131` lines): failed before fix (`EXIT_FAIL_BEFORE:1`) and passes after fix (`EXIT_MRWL:0`).

## Reused
- `formatBlankPositionsHeader` in `components/vault/partial-key-recovery/partial-key-pair-template-section.tsx`.
- Existing `<PartialKeyRecoveryGrid />` inside `PartialKeyPairTemplateSection` (no duplicated 64-slot grid).
- `getVanitySessionWorkerCap().cap` in `store/partial-key-coordinator.ts`.
- `indexExceedsMaxRepeat` and `normalizePkrMaxRepeat` in `lib/partial-key-recovery/repeat-filter.ts` via the new `fillChunkSkipMask` helper.
- `setupHappyDomEnv` in `scripts/test-pkr-single-view-collapse.tsx` and `scripts/test-pkr-max-repeat-worker-log.tsx`.

## Changed
- `package.json`: `"version"` bumped `"0.1.48"` -> `"0.1.49"`.
- `store/partial-key-coordinator.ts` (`199` lines)
- `components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx` (`143` lines)
- `components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx` (`29` lines)
- `components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx` (`144` lines)
- `components/vault/use-partial-key-recovery-log.ts` (`164` lines)
- `lib/partial-key-recovery/repeat-filter.ts` (`94` lines)
- `lib/partial-key-recovery/engines/linear/batch-stepper.ts` (`199` lines)
- `lib/partial-key-recovery/engines/linear/worker.ts` (`152` lines)
- `lib/partial-key-recovery/engines/linear/worker-runner.ts` (`116` lines)
- `lib/partial-key-recovery/worker-types.ts` (`114` lines)
- `lib/partial-key-recovery/worker-log-types.ts` (`110` lines)
- `lib/partial-key-recovery/worker-log.ts` (`199` lines)
- `lib/partial-key-recovery/pool.ts` (`189` lines)
- `lib/partial-key-recovery/multi-job/multi-job-types.ts` (`165` lines)
- `lib/partial-key-recovery/multi-job/multi-job-coordinator.ts` (`196` lines)
- `lib/partial-key-recovery/pair1-handlers.ts` (`168` lines)
- `lib/partial-key-recovery/launch-wiring.ts` (`177` lines)
- `scripts/test-pkr-multi-pair-ui.tsx`
- `scripts/test-pkr-vanity-worker-parity.tsx`
- `STATE.md`, `ARCHITECTURE.md`

## New
- `components/vault/partial-key-recovery/partial-key-pair-template-section.tsx` (`91` lines)
- `scripts/test-pkr-single-view-collapse.tsx` (`98` lines)
- `scripts/test-pkr-max-repeat-worker-log.tsx` (`131` lines)
- `report/2026-12-26/003-pkr-worker-sync-single-view-maxrepeat-report.md` (this report)

## Literal evidence

### Before-fix failures (recorded prior to fix)
- Pair #1 worker-count sync (`scripts/test-pkr-multi-pair-ui.tsx:81`): failed `'1' !== '4'` (`EXIT_BEFORE:1`).
- `maxRepeat=2` worker activity (`scripts/test-pkr-max-repeat-worker-log.tsx:62`): failed `AssertionError [ERR_ASSERTION]: W1 tries must be > 0 under maxRepeat=2 (got 0)` (`EXIT_FAIL_BEFORE:1`).

### Line counts (`wc -l`)
```text
    94 lib/partial-key-recovery/repeat-filter.ts
   199 lib/partial-key-recovery/engines/linear/batch-stepper.ts
   152 lib/partial-key-recovery/engines/linear/worker.ts
   116 lib/partial-key-recovery/engines/linear/worker-runner.ts
   114 lib/partial-key-recovery/worker-types.ts
   110 lib/partial-key-recovery/worker-log-types.ts
   199 lib/partial-key-recovery/worker-log.ts
   189 lib/partial-key-recovery/pool.ts
   165 lib/partial-key-recovery/multi-job/multi-job-types.ts
   196 lib/partial-key-recovery/multi-job/multi-job-coordinator.ts
   168 lib/partial-key-recovery/pair1-handlers.ts
   177 lib/partial-key-recovery/launch-wiring.ts
   164 components/vault/use-partial-key-recovery-log.ts
   144 components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx
    91 components/vault/partial-key-recovery/partial-key-pair-template-section.tsx
   143 components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx
    29 components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx
   199 store/partial-key-coordinator.ts
   131 scripts/test-pkr-max-repeat-worker-log.tsx
    98 scripts/test-pkr-single-view-collapse.tsx
  2878 total
```

### Regression tests (all passing after fix)
```text
PASS all-repeat maxRepeat=2: W1 state=finished, tries=8192, skipped=8192, speed=910222/s
PASS mixed maxRepeat=1 sample: stepsDone=225, skipped=31, sample=0xc8550761... @ #65793
PASS 4-worker maxRepeat=2: W1=running/4096, W2=running/4096, W3=running/4096, W4=running/4096
ALL MAX-REPEAT WORKER LOG REGRESSION TESTS PASSED
EXIT_MRWL:0

PASS unified coordinator: single-run (Pair #1) + multi-pair share budget <= 4 and history
PASS maxRepeat correctness (nibble+byte n=1..4, planted '0000' hit when off) & warmed perf (off=52.4ms, on4=49.5ms)
PASS wrap-around sharding no-gap/no-dup + Start/Middle/End UI + maxRepeat warning UI
ALL PKR UNIFIED / MAX-REPEAT / START-OFFSET TESTS PASSED
EXIT_URO:0

ALL WORKER SAMPLE LOG TESTS PASSED
EXIT_WSL:0

PASS per-pair worker control: defaults to hardwareConcurrency-1 (4), accepts 2w
ALL MULTI-PAIR UI TESTS PASSED
EXIT_MPUI:0

PASS single-view merge: Multi-Pair Queue sole view with Pair #1 present on page load
PASS collapsed default: "60 known · 4 blank: 60–63" shown with 0 slot buttons mounted
PASS expanded grid: 64 slots, paste auto-pad, and tap-to-toggle reused cleanly
PASS re-collapse: summary updated to "15 known · 49 blank: 0, 16–63" and grid hidden
PASS Pair #1 workerCount sync: tracks budget when default, preserves/clamps custom choice
ALL SINGLE-VIEW & COLLAPSE TESTS PASSED
EXIT_SVC:0

PASS SSR fallback: Vanity cap=8, PKR getDefaultWorkerBudget()=8
PASS desktop 2-core: Vanity max=8, PKR single-view Pair #1 max=8 (Budget: 8w, no duplicate panel)
PASS desktop 8-core: Vanity max=8, PKR single-view Pair #1 max=8 (Budget: 8w, no duplicate panel)
PASS mobile 8-core coarse: Vanity max=6, PKR single-view Pair #1 max=6 (Budget: 6w, no duplicate panel)
ALL VANITY/PKR WORKER PARITY TESTS PASSED
EXIT_PARITY:0

ALL COMBINED COORDINATOR & SHARED BUDGET TESTS PASSED
EXIT_CC:0
EXIT_UI:0
EXIT_BSGS:0
EXIT_FR:0
EXIT_HIST:0
EXIT_WORKER:0
```

### Typecheck, Lint, Build (run sequentially)
```text
EXIT_TSC:0
EXIT_LINT:0
✓ Compiled successfully in 62s
✓ Generating static pages (44/44)
├ ○ /recover/partial-key                       28 kB         444 kB
EXIT_BUILD:0
```

### Live dev server checks (after `rm -rf .next` + `restart_dev_server`)
```text
VERSION_BODY:{"version":"0.1.49","sha":"dev","buildId":"0.1.49-dev-20261226T053547Z","buildTime":"2026-12-26T05:35:47.988Z"}
VERSION_HTTP:200
LOGIN_HTTP:200
PKR_HTTP:302
```
*(Note: first cold-start `curl` to `/login` timed out at `15s` during dev compilation and immediately succeeded with `LOGIN_HTTP:200` on retry.)*

### Checksums (`sha256sum`)
```text
524deea20d493b7ced08f76b8d5603975eee2d230fd410ec986a7106804be497  store/partial-key-coordinator.ts
a0df8a5880d8fd876a14dfc541431e64f8fcb61f4a8e7a79fe56b07b23eec4e3  components/vault/partial-key-recovery/partial-key-pair-template-section.tsx
886ed7b512b1ae347bae9d632217c6d408a56a1a9d001c85ae17f5d7430fc24b  components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx
5b7017e8b4866dff3e5e13c838549179c4f2d8017cc6e76b7f0b4b9345569d05  components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx
b710d119b86018272b3a76e25840daf87870036b5daaf3068642d3c04365dd8e  components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx
43136d77a27093d1c11aaf44810a565a8dbfa77665cc166be5cbb93c56d06ff5  lib/partial-key-recovery/repeat-filter.ts
ceabff875e4885363150b44d578ad548b8f5f5649c63689fd75b8eda86a13d51  lib/partial-key-recovery/engines/linear/batch-stepper.ts
b72863dbb07365517427f115a00f515911b2c7d03da075a5153762958f753e0d  lib/partial-key-recovery/engines/linear/worker.ts
1c4e0b23ccc6e2c55d53b31e7ab09a9537f6e01160e8dd73f4fe35b17e04cda2  lib/partial-key-recovery/engines/linear/worker-runner.ts
997193b0012430c8215c2c1dfa0b7059af1d0b0ce0509688e51a7f3f0e9e99de  lib/partial-key-recovery/worker-types.ts
e71a61de398aea9eef1176bbbe89d63554f559e0f1ba53442adc289e6fdac127  lib/partial-key-recovery/worker-log-types.ts
84a74138c26c2bb0fb5b36cd2de2ca233fc32163835abf13f147a1c5d99164db  lib/partial-key-recovery/worker-log.ts
838f315d8e3453ddf3f77bbe27b32964d11d363ed0244a3ea40825cad4fbc40e  lib/partial-key-recovery/pool.ts
7a17931b8920c49524c20188aa332e8ce053300cbcb1e0d0afe22daeb3dcfd4f  lib/partial-key-recovery/multi-job/multi-job-types.ts
53bfa76ad8e74dbcc2877b771de2d36798fa2ac7e274aee3c0981bbb82ae4f5e  lib/partial-key-recovery/multi-job/multi-job-coordinator.ts
dbcd1b08997c840b528a5ddba807e17253f0983a9fd7fb6fbc41a6973c9f65b4  lib/partial-key-recovery/pair1-handlers.ts
98ed13014ff75da2c0288eee39487c1dfe60160267f4846aeedf822ad0958fee  lib/partial-key-recovery/launch-wiring.ts
2225e45f77ccc5d321fbc785f271eb307857452fdec76081bf00005922d1169f  components/vault/use-partial-key-recovery-log.ts
010df90d6e25b59e6db381846edc85de97f25e085a1838e6f0917e018c8d19b1  scripts/test-pkr-max-repeat-worker-log.tsx
2644845b22ed9b2a48fe973270544f164a085af3164f93cddb8482be6925aa01  scripts/test-pkr-single-view-collapse.tsx
cbc995a6d5c39c772360f23732a47474b68e9853dedaaa82abeee3550a891e24  package.json
```

### Directory counts
- `components/vault/partial-key-recovery/`: `27` files (`217` flat files remain in `components/vault/`).
- `scripts/`: `126` files.
- `report/`: `96` report files (`001`–`003` in `report/2026-12-26/`).

## Problems
- First draft of `scripts/test-pkr-max-repeat-worker-log.tsx` test #2 used `0x100..0x200` on a 6-blank template with `maxRepeat=1`, which starts with `000` (three consecutive zeros, all skipped); fixed to `0x010100..0x010200`, which genuinely exercises mixed evaluated + skipped-end (`0x0101ff`) candidates.
- First `curl` to `/login` timed out at `15s` during initial dev server cold compile; second request returned `LOGIN_HTTP:200`.
- `MONGODB_URI` remains unset in this sandbox environment, so live MongoDB round-trip checks (`recovery_templates`, `recovery_blocks`) remain skipped.
- `/app/applet` is not initialized as a git repository (`git diff` unavailable).

## Noticed
- `partial-key-recovery-panel.tsx` is no longer mounted on `/recover/partial-key` but is retained intact because `scripts/test-partial-key-recovery-ui.tsx` and `scripts/test-bsgs-and-dlp-lab.tsx` still import and exercise it.
- In `worker-log.ts`, `deriveSlotState` now transitions to `'running'` on `slot.speed > 0 || slot.tries > 0 || slot.skippedCount > 0 || slot.size > 0 || slot.currentOffset > slot.shardStart`, preventing `'warming'` stalls even during pure-skip ranges.
- Because `batch-stepper.ts` (`199` lines) and `worker-log.ts` (`199` lines) and `store/partial-key-coordinator.ts` (`199` lines) are each 1 line below the 200-line cap, future changes in those files should extract helpers rather than appending inline.

## Next step
- Manually smoke-test `/recover/partial-key` in a browser with `maxRepeat=2` on an 8-blank template starting at `0x00000000` to confirm the live Web Worker card advances `tries`, leaves `"warming"`, and shows `"Skipping repeats (…)…"` until the first valid sample arrives.
- Run `test-recovery-templates-auth.ts` and `test-recovery-blocks-claim.ts` against an environment with `MONGODB_URI` & `MONGODB_DB` configured to verify live MongoDB `200` round-trips.
- Continue `ROADMAP.md` "Now: protect what exists" items (bind dev/start to `127.0.0.1`, backup/restore test, enforce type/lint errors in `next.config.ts`, git init).
