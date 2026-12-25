2026-12-25T04-01-54Z
# Complete `lib/partial-key-recovery/` Subfolder Reorganization Cleanup (`v0.1.42`)

## What changed
1. Resumed the interrupted `v0.1.42` subfolder reorganization of `lib/partial-key-recovery/` where modules had been moved into:
   - `engines/linear/` (`batch-affine-math.ts`, `batch-stepper.ts`, `worker-runner.ts`, `worker.ts`)
   - `engines/bsgs/` (`bsgs-math.ts`, `bsgs-runner.ts`)
   - `engines/kangaroo/` (`kangaroo-coordinator.ts`, `kangaroo-math.ts`, `kangaroo-walker.ts`)
   - `history/` (`history-builder.ts`, `history-grouping.ts`, `history-sanitize.ts`, `history-storage.ts`, `history-sync.ts`, `history-types.ts`)
   - `multi-job/` (`multi-job-coordinator.ts`, `multi-job-types.ts`)
   - `sync/` (`block-sync.ts`, `template-sync.ts`)
2. Diffed all 19 old flat `.ts` files against their subfolder counterparts to confirm only relative import paths differed, verified zero remaining references in `app/`, `components/`, `hooks/`, `store/`, `types/`, `scripts/`, and active `lib/` files, and deleted the 19 orphaned root-level duplicate `.ts` files (`lib/partial-key-recovery/` now cleanly holds `37` files).
3. Verified all 11 core/worker/UI PKR tests, TypeScript check, ESLint across all 4 suites, and full Next.js production build at `v0.1.42`.

## Reused
- `lib/partial-key-recovery/{index,pool,launch-wiring,resume-wiring,engine-selector,public-key-resolver}.ts`
- `components/vault/use-partial-key-recovery.ts`

## Changed
- `STATE.md`, `ARCHITECTURE.md` (updated for `v0.1.42` subfolder layout)
- Deleted 19 stale flat duplicate `.ts` files under `lib/partial-key-recovery/` after verifying zero callers

## New
- `report/2026-12-25/004-pkr-subfolder-cleanup-report.md`

## Literal evidence
### Verification output
```
lib:328 pkr:37
$ timeout 180 bun x tsc --noEmit --pretty false -> EXIT_TYPECHECK:0
$ timeout 180 npm run lint -> EXIT_LINT:0
PASS scripts/test-partial-key-recovery.ts
PASS scripts/test-partial-key-recovery-worker.ts
PASS scripts/test-partial-key-recovery-history.tsx
PASS scripts/test-pkr-multi-client-blocks.ts
PASS scripts/test-pkr-multi-job.ts
PASS scripts/test-pkr-multi-pair-ui.tsx
PASS scripts/test-pkr-perf-and-offsets.ts
PASS scripts/test-pkr-target-normalizer.ts
PASS scripts/test-pkr-two-client-resume.ts
PASS scripts/test-pkr-vanity-worker-parity.tsx
PASS scripts/test-pkr-worker-sample-log.tsx
$ timeout 240 npm run build -> ✓ Compiled successfully in 65s | ✓ Generating static pages (44/44) | EXIT_BUILD:0
```

### SHA-256 Checksums & Git Status
- `git diff --stat`: `warning: Not a git repository.` (exit `129`).
```
2d2572ecee85620b8163bc333dd4c6bd928a1174f1b3ccef5018600795c96d64  package.json
569d6248f630e2e325cfdf86e526492677345b6a90bd6644ef024770e7696328  lib/partial-key-recovery/index.ts
200b9da8f22642ef144c9ab0c04bfe50f68d0a8a45342820b3a7cffdd3fe9321  lib/partial-key-recovery/pool.ts
```

## Problems
- Workspace has no `.git` repository (`git diff --stat` exits `129`), and `MONGODB_URI` is unset locally so live DB tests remain skipped.

## Noticed
1. `lib/partial-key-recovery/engines/linear/batch-stepper.ts` (`203` lines), `lib/partial-key-recovery/pool.ts` (`212` lines), and `lib/partial-key-recovery/index.ts` (`255` lines) remain slightly over the 200-line file cap.
2. Pre-existing unrelated assertion at `scripts/test-partial-key-recovery-ui.tsx:90` still expects the removed `'2 cores · 2 shards'` label.

## Next step
- Clean `.next`, restart dev server for live `v0.1.42` check, and run final `compile_applet` + `lint_applet` verification.
