# Partial Key Recovery Route Move, Multi-Pair UI, Sample Log Target Highlight & `recovery_blocks` (`v0.1.31`)

- Timestamp (UTC): `2026-12-24T06-59-25Z`
- Version: `0.1.31` (bumped from `0.1.30`)
- Git status: `/app/applet` is not a git repository (`git diff --stat` unavailable); SHA-256 digests recorded below.

## Summary of Changes
1. **Moved Partial Key Recovery to `/recover/partial-key`**:
   - Added `app/recover/partial-key/page.tsx` and `components/vault/partial-key-recovery-route-client.tsx` reusing `PartialKeyRecoveryPanel` (including `DlpAlgorithmLab`) and hosting `PartialKeyMultiPairPanel`.
   - Updated `components/vault/vanity-section-tabs.tsx` (direct `<Link href="/recover/partial-key">`), removed inline render branch from `components/vault/vanity-secondary-panels.tsx`, updated `components/layout/header.tsx`, `components/layout/mobile-bottom-nav.tsx`, `components/layout/command-palette.tsx`, and added a link in `app/recover/page.tsx` leaving BIP-39 `RecoveryPanel` untouched.
2. **Multi-Pair UI (`app/recover/partial-key`)**:
   - Added `components/vault/use-partial-key-multi-jobs.ts`, `components/vault/partial-key-multi-pair-card.tsx` (`139` lines), and `components/vault/partial-key-multi-pair-panel.tsx` (`100` lines) reusing `lib/partial-key-recovery/multi-job-coordinator.ts` (zero second coordinator).
   - Fixed a real bug found by our two-pair UI DOM test in `lib/partial-key-recovery/multi-job-coordinator.ts`: `options.onJobDone?.(setState(jobId, { status: 'stopped' }))` short-circuited `setState` when `onJobDone` was omitted, leaving stopped queued jobs displayed as `'queued'`. Now `setState` executes unconditionally before `options.onJobDone?.(st)`.
   - Used deterministic initial pair ID (`pkr-pair-initial-1`) to avoid SSR hydration mismatch.
3. **Sample Log Full Address + Case-Insensitive Target Highlighting**:
   - Added pure `diffAddressWithTarget` in `lib/partial-key-recovery/sample-format.ts` (strips `0x` before comparing the 40 hex chars so `"0x"` never causes false prefix runs; detects prefix/suffix contiguous runs of length `>= 3`).
   - Threaded optional `targetAddress` through `worker-log-types.ts`, `worker-log.ts`, `use-partial-key-recovery-log.ts`, `use-partial-key-recovery.ts`, `partial-key-recovery-activity-log.tsx`, `partial-key-recovery-worker-card.tsx` (`arePropsEqual` updated), and `partial-key-recovery-sample-row.tsx` (full address displayed directly with `break-all`, tap-to-copy, `matchCount/40 match` badge, `motion-safe:animate-pulse motion-reduce:animate-none` on `strongRun` spans, 4Hz cap retained, memory-only).
4. **MongoDB `recovery_blocks` Collection & Authenticated API Route**:
   - Added `lib/db/recovery-blocks-db.ts` (`197` lines) with fixed `RECOVERY_BLOCK_SIZE = 2^22`, unique index `(runId, blockIndex)`, index `(runId, status)`, atomic `findOneAndUpdate` reuse + duplicate-key-safe sparse block insert retry, `markBlockDone`, `releaseBlock`, `getBlockCounts`, and `deleteRecoveryBlocksByRunId` / `deleteRecoveryBlocksByUser` (zero private keys stored).
   - Added `app/api/secrets/recovery-blocks/[runId]/route.ts` (`95` lines `< 100`) with `verifyCsrfOrigin`, `authenticateSecretRoute`, `checkSecretRateLimit`, `GET` counts, `POST` (`claim-next-free-block`, `mark-done`, `release`), and `DELETE` cleanup; cascade-deleted in `app/api/recover/history/route.ts`.
5. **Dynamic Block Claiming in `pool.ts` & `multi-job-coordinator.ts`**:
   - Added `lib/partial-key-recovery/block-sync.ts` (`150` lines) with `createRecoveryBlockClient` and `createDynamicBlockTracker`.
   - Wired optional `blockClient` into `lib/partial-key-recovery/pool.ts` (workers claim next free block on finish, mark done on completion, release unclaimed on stop/error, fall back to local sequential shards when unreachable) and optional `blockClientFactory` into `multi-job-types.ts` / `multi-job-coordinator.ts`.

## Before / After Route Search Highlights
- **Before**: `vanity-section-tabs.tsx:6,50,51` (`partial-key-recovery` inline tab), `vanity-secondary-panels.tsx:4,71,74` (`<PartialKeyRecoveryPanel />`), `header.tsx:43` (single `/recover`), `mobile-bottom-nav.tsx:147`, `command-palette.tsx:27`.
- **After**: Zero inline `partial-key-recovery` tab remnants in `vanity-section-tabs.tsx` or `vanity-secondary-panels.tsx`; dedicated `app/recover/partial-key/page.tsx` linked from `header.tsx:44`, `mobile-bottom-nav.tsx:160`, `command-palette.tsx:28`, `vanity-section-tabs.tsx:50`, and `app/recover/page.tsx:12`.

## Literal Test, Typecheck, Lint & Build Outputs
- `test-recovery-blocks-claim.ts`:
  ```
  503 unset SITE_PASSCODE: GET=503, POST=503, DELETE=503
  401 fake Bearer: GET=401, POST=401
  validation: csrf=403, badId=400, badAction=400, badTotal=400
  PASS concurrent claim: client-A=[0,2,4,6,8], client-B=[1,3,5,7,9], duplicates=0
  PASS release/reclaim/mark-done: counts={"free":0,"claimed":9,"done":1,"totalAllocated":10}
  NOTE: live MongoDB 200 round-trip skipped (MONGODB_URI unset in this sandbox)
  ALL RECOVERY BLOCKS TESTS PASSED
  EXIT_BLOCKS:0
  ```
- `test-pkr-multi-client-blocks.ts`:
  ```
  PASS multi-client no-overlap: client-1=128, client-2=128, uniqueKeys=256, overlaps=0, counts={"free":0,"claimed":0,"done":8,"totalAllocated":8}
  PASS offline fallback: total=256, uniqueKeys=256, syncFallback=true
  ALL MULTI-CLIENT BLOCK POOL TESTS PASSED
  EXIT_MULTI_CLI:0
  ```
- `test-pkr-multi-pair-ui.tsx`:
  ```
  PASS two-pair queue: Pair #1 running (1w split), Pair #2 queued under budget=1w
  PASS stop all: both pairs cleanly transitioned to stopped
  ALL MULTI-PAIR UI TESTS PASSED
  EXIT_MULTI_UI:0
  ```
- `test-pkr-worker-sample-log.tsx`:
  ```
  PASS contiguous: header="Blanks: pos 60–63", fillIn="ffff" (4 chars) -> 0xa10d211fac606a795b650fbe8783e62aba143610 at #65535
  PASS scattered: header="Blanks: pos 4, 12, 60–61", fillIn="ffff" (4 chars) -> 0xb5a46144239869f541b6b657aea1ed82837ebec9 at #65535
  PASS diffFillInChars: highlights changed positions only
  PASS UI: full address, 7/40 match badge, prefix=4/suffix=3 strong animated runs, reduced-motion, 4Hz cap, and tap/copy verified
  PASS memory-only: zero localStorage/sessionStorage/indexedDB/fetch/console in sample log & worker pipeline
  ALL WORKER SAMPLE LOG TESTS PASSED
  EXIT_LOG:0
  ```
- `test-partial-key-recovery-ui.tsx`: `EXIT_UI:0` (all 4 cases passed, incl. `/recover/partial-key` link check).
- `test-pkr-multi-job.ts`: `EXIT_MJ:0`.
- `test-partial-key-recovery-worker.ts`: `EXIT_WORKER:0`.
- `test-pkr-target-normalizer.ts`: `EXIT_NORM:0`.
- `test-pkr-two-client-resume.ts`: `EXIT_TWO:0`.
- `test-recovery-templates-auth.ts`: `EXIT_TPL_AUTH:0` (live MongoDB skipped: `MONGODB_URI` unset).
- `npm run typecheck`: `EXIT_TYPECHECK:0`.
- `eslint` (changed files per directory): `EXIT_ESLINT_APP:0`, `EXIT_ESLINT_COMP:0`, `EXIT_ESLINT_LIB:0`, `EXIT_ESLINT_SCRIPTS:0`.
- `compile_applet`: `Build succeeded - the applet is compiled`.
- Dev server check after restart: `GET /api/version` -> `{"version":"0.1.31","sha":"dev","buildId":"0.1.31-dev-20261224T065926Z","buildTime":"2026-12-24T06:59:26.783Z"} HTTP:200`, `GET /recover/partial-key HTTP:302` (auth middleware redirect to `/login`), `GET /recover HTTP:302`.

## SHA-256 Checksums
- `package.json`: `beba01821a51a7f33daad227063d14912da90915fa7128da0fdec097a4ab4e57`
- `lib/db/recovery-blocks-db.ts`: `d130162b1b2454ac1157c0fe894e0daceaee03160992e349820fcf3215053f9d`
- `app/api/secrets/recovery-blocks/[runId]/route.ts`: `ade5401d3238bc7acb6864e125c37d9e22f4487df8281f97a4cd10878d56e1c1`
- `app/api/recover/history/route.ts`: `10442b0e77de70d6853d8bd3015d78083a5ffa3a5af796f848cc7b51ae6d60f3`
- `lib/partial-key-recovery/block-sync.ts`: `73321896fd0053585ce02676c4eb81614ddc0f6a7d68f939bab1f0a4619f9e55`
- `lib/partial-key-recovery/pool.ts`: `9b28c9fff5556f7a85c3552d6381baf416fb93dcb709b171919a55f8cc814710`
- `lib/partial-key-recovery/multi-job-types.ts`: `245d83036bdff529fddc8bc876e6603dd1faf84182b0aefa8fbea43f2aed83c4`
- `lib/partial-key-recovery/multi-job-coordinator.ts`: `6f17679dd01a9088d82aae6a7d0ad9f72cf884adede7966cc33e6ad1fb59e2a4`
- `lib/partial-key-recovery/sample-format.ts`: `180558e23268544729ce3d776d6c137ea90962c2c557b77189502375e6e51800`
- `lib/partial-key-recovery/worker-log-types.ts`: `d85352fe42515a7196159115d19ffbb1d77e43d883987f0082529805eea7d8cd`
- `lib/partial-key-recovery/worker-log.ts`: `6f840614e96bf329e6d3eb86ef632a423a0c5a912d27f982c6e47889facb7365`
- `lib/partial-key-recovery/index.ts`: `3ce17ae80d36e436157f4a20c75c538a4ef9d7dee0574c93861f7e38c8885929`
- `components/vault/use-partial-key-recovery-log.ts`: `9026980b6d1fd189825d6f408f1a2af1f5f9645208f88946d52b26b27ddcb2bc`
- `components/vault/use-partial-key-recovery.ts`: `9d1663c2cb42e513df72da2491ab19110fdcbe45a64ff976a815148112c49d96`
- `components/vault/partial-key-recovery-activity-log.tsx`: `4f5bf7a7f2ed5d0a897535c12845ecda3c09374ff554deeb9e4bf79c1716b37f`
- `components/vault/partial-key-recovery-worker-card.tsx`: `37edabd4ab86a575869456411a0e2a7786babd6f8fd3a9f04976be14aafba356`
- `components/vault/partial-key-recovery-sample-row.tsx`: `c16be49f83bad62d7282250c32a25621943b8e8d8d2fd9a7f7037939dff4d7db`
- `components/vault/use-partial-key-multi-jobs.ts`: `8d4c99a798b637eb857dde2f287f0c8ab3d292a5d8e6019b7364c93b22a57d11`
- `components/vault/partial-key-multi-pair-card.tsx`: `46921800f75517daac70f2983fd508e898396fcc543cce243e0313b7cecb521b`
- `components/vault/partial-key-multi-pair-panel.tsx`: `99b0e0c2a649415e4cbe43045b4b69ced0a947f8c5506c411e8216cda761268b`
- `components/vault/partial-key-recovery-route-client.tsx`: `84609bf40d0f8d069237bb5134d8166d8152d9fbef55e0daf1899d1da3aac6be`
- `app/recover/partial-key/page.tsx`: `106401f10edb277eeee93d2f191e6841ac17d0bb71167ea899ee02deb6f19ed1`
- `app/recover/page.tsx`: `8e24492fa179c98a55c2b5a0d765a566f4a59fd7b0541ea3414780d33c01bc3c`
- `components/vault/vanity-section-tabs.tsx`: `53401527072580977cbd3168f8250242b651ae1d82eb4984e3ae35738b603f1d`
- `components/vault/vanity-secondary-panels.tsx`: `0777e87e6e1db2d7cc9e8aa5fd5b722d7a1945ab2d5b58ac1806b0ae60219e8a`
- `components/layout/header.tsx`: `0739615288ded7f66f5c4e4260b0293f42267112f338af8c2f1245d0b2de6c50`
- `components/layout/mobile-bottom-nav.tsx`: `b8d36bdb7ac710f12e4e89a21c956cfde2c3eb529e36314a894a96cfec6cd9df`
- `components/layout/command-palette.tsx`: `0b0b28bd7c64862e410ebcea5a3bd9a0738793f3918c8472161ad737337e9623`
- `scripts/test-recovery-blocks-claim.ts`: `674a1451fc1bab05db8fd221e8dd35cc22902027c129553e72a3a0c792af6015`
- `scripts/test-pkr-multi-client-blocks.ts`: `4d9486654af446d1fb0f9bc06ee29cb259a4b1e4d38da1dc9fe00e2eb4762960`
- `scripts/test-pkr-multi-pair-ui.tsx`: `edfc89b267603457a34842b861e1c46b5ed7e0e93cbb40a8940bfb422b5b6535`
- `scripts/test-pkr-worker-sample-log.tsx`: `cbad25cdb68962d3d2d06d306078a934bdcb971b812a6fcccaec5cd3cef18df5`
- `scripts/test-partial-key-recovery-ui.tsx`: `f299797ccc362d93a9a15a4c705304a278a0b6c87a0b7ca321ed15808704e4f2`
