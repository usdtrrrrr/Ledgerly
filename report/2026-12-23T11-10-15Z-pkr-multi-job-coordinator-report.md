# Partial Key Recovery Multi-Job Coordinator — 2026-12-23T11-10-15Z

## What changed
- Added `lib/partial-key-recovery/multi-job-types.ts` (98 lines) and `lib/partial-key-recovery/multi-job-coordinator.ts` (187 lines) with zero `store/` imports and without modifying `use-partial-key-recovery.ts`.
- Enforces `Math.max(1, hardwareConcurrency - 1)` worker budget split at launch; queues excess template+target jobs automatically until workers free up.
- Isolates each job's target comparison, worker pool, progress, checkpoint state, stop handle, and matches while preserving stored shard ranges on Resume and leaving single-job execution untouched.

## Reused
- `lib/partial-key-recovery/pool.ts` (`startPartialKeyRecoveryPool`)
- `lib/partial-key-recovery/sharding.ts` (`createRecoveryShards`)
- `lib/partial-key-recovery/cursor.ts`
- `lib/partial-key-recovery/target-normalizer.ts`

## Changed
- `lib/partial-key-recovery/index.ts` (238 lines)

## New
- `lib/partial-key-recovery/multi-job-types.ts` (98 lines)
- `lib/partial-key-recovery/multi-job-coordinator.ts` (187 lines)
- `scripts/test-pkr-multi-job.ts`
- `report/2026-12-23T11-10-15Z-pkr-multi-job-coordinator-report.md`

## Literal evidence
### `npx tsx scripts/test-pkr-multi-job.ts; echo "EXIT_MJ:$?"`
```
PASS budget: hardwareConcurrency - 1 (min 1)
PASS multi-job: maxConcurrent=2<=2, 3/3 isolated matches, queuing & checkpoints verified
PASS resume+stop: stored shard ranges preserved and stopped job isolated
ALL PKR MULTI-JOB COORDINATOR TESTS PASSED
EXIT_MJ:0
```

### Boundary check (`grep` for `store/` imports in `lib/`)
- `multi-job-coordinator.ts` and `multi-job-types.ts`: 0 imports from `store/`, `components/`, or `app/`.

### `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

### SHA-256 checksums
```
7e53164de7bc58e515e67a4f2baa74b176bd67282844abd75dde9008b5556a50  lib/partial-key-recovery/multi-job-types.ts
0a67f9968244a477a08738411a8659522cebb673373a7607b56c844fd5f5c851  lib/partial-key-recovery/multi-job-coordinator.ts
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- Multi-job coordinator is exercised offline via synthetic small-blank pairs in `scripts/test-pkr-multi-job.ts`; UI queue controls can wire directly to `createMultiJobRecoveryCoordinator` when requested.

## Next step
- Expose a multi-job queue panel under `components/vault/` only if requested.
