# Partial Key Recovery Multi-Job Coordinator & Stored Shard Resume — 2026-12-24T02-19-24Z

## What changed
- Audited and hardened `lib/partial-key-recovery/multi-job-coordinator.ts` (190 lines `< 200`, zero `store/` imports) and `lib/partial-key-recovery/pool.ts` (207 lines, shrunk from 210):
  - Added optional `savedShards` to `PartialKeyRecoveryPoolOptions` in `pool.ts` and passed resolved `shards` from `multi-job-coordinator.ts` so Resume strictly preserves stored (including non-uniform) shard ranges while keeping single-job defaults unchanged.
  - Enforced per-job target validation (requiring a valid normalized `targetAddress` or `targetPublicKey`) and returned `boolean` from `startJob` so invalid queued jobs do not stall the queue.
  - Kept `components/vault/use-partial-key-recovery.ts` unchanged (306 lines).
- Extended `scripts/test-pkr-multi-job.ts` to verify non-uniform stored shard ranges (`[0..5]` complete + `[5..16]` resumed) and cross-target non-match isolation alongside `hardwareConcurrency - 1` worker budgeting, FIFO queuing, per-job progress/checkpoints, and isolated stop.
- Bumped `package.json` `"version"` from `"0.1.26"` to `"0.1.27"` per `RULES.md §10`.

## Reused
- `lib/partial-key-recovery/pool.ts` (`startPartialKeyRecoveryPool`)
- `lib/partial-key-recovery/sharding.ts` (`createRecoveryShards`)
- `lib/partial-key-recovery/cursor.ts` (`createRecoveryCursor`)
- `lib/partial-key-recovery/multi-job-types.ts` (98 lines)
- `lib/partial-key-recovery/target-normalizer.ts`

## Changed
- `lib/partial-key-recovery/pool.ts` (207 lines)
- `lib/partial-key-recovery/multi-job-coordinator.ts` (190 lines)
- `scripts/test-pkr-multi-job.ts` (161 lines)
- `package.json` (`0.1.27`)

## New
- `report/2026-12-24T02-19-24Z-pkr-multi-job-saved-shards-report.md`

## Literal evidence
### `npx tsx scripts/test-pkr-multi-job.ts; echo "EXIT_MJ:$?"`
```
PASS budget: hardwareConcurrency - 1 (min 1)
PASS multi-job: maxConcurrent=2<=2, 3/3 isolated matches, queuing & checkpoints verified
PASS resume+stop+isolation: non-uniform stored shard ranges preserved, stop & target isolation verified

ALL PKR MULTI-JOB COORDINATOR TESTS PASSED
EXIT_MJ:0
```

### File line counts & boundary check
```
   98 lib/partial-key-recovery/multi-job-types.ts
  190 lib/partial-key-recovery/multi-job-coordinator.ts
  207 lib/partial-key-recovery/pool.ts
  306 components/vault/use-partial-key-recovery.ts
  801 total
ZERO_STORE_IMPORTS_IN_PKR
```

### `npm run typecheck; echo "EXIT_TYPECHECK:$?"`
```
> ledgerly@0.1.27 typecheck
> tsc --noEmit
EXIT_TYPECHECK:0
```

### `npm run lint; echo "EXIT_LINT:$?"`
```
> ledgerly@0.1.27 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0
```

### `npm run build; echo "EXIT_BUILD:$?"`
```
✓ Compiled successfully in 60s
✓ Generating static pages (43/43)
+ First Load JS shared by all                 103 kB
ƒ Middleware                                 73.9 kB
EXIT_BUILD:0
```

### SHA-256 checksums
```
7e53164de7bc58e515e67a4f2baa74b176bd67282844abd75dde9008b5556a50  lib/partial-key-recovery/multi-job-types.ts
afe3966659473de5d7e935ab8edd35d0dde6d8df1e9572d48e7a5ef9b42929eb  lib/partial-key-recovery/multi-job-coordinator.ts
bf13af47b20fe82d8b82133035a494e46b31f491d15e6d1687f8a875fb49e824  lib/partial-key-recovery/pool.ts
8ea145894ecb8b5171b1b93c4def95711386141790d15702d2888583d6dc51d6  package.json
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `lib/partial-key-recovery/pool.ts` remains slightly over 200 total lines (207 lines, down from 210) because it coordinates all three engines (`linear`, `bsgs`, `kangaroo`).
- Multi-job queueing waits on `queue[0]` when a resumed job requests more workers than currently free; smaller queued jobs behind a large resumed job remain FIFO-ordered.

## Next step
- Expose UI controls for launching concurrent template+target pairs via `createMultiJobCoordinator` if requested.
