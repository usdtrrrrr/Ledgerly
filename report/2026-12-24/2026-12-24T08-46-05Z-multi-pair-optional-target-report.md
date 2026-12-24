# Multi-Pair Queue Optional Target Report

Generated: `2026-12-24T08-46-05Z`
App version: `0.1.33` -> `0.1.35` (`package.json`, combined patch bump covering Multi-Pair optional target and Vanity exclusion engine)

## What changed
- Allowed leaving the target address/public key field empty in the Multi-Pair Queue, matching single-job Partial Key Recovery (`use-partial-key-recovery.ts`), which treats the target as optional and matches against the user's own EVM wallets (or runs scan-only when none exist).
- Invalid templates and malformed non-empty targets remain blocked in the card Start button, panel Start all button, and `multi-job-coordinator.ts`.

## Reused
- `lib/partial-key-recovery/multi-job-coordinator.ts` (single coordinator, no duplicate coordinator)
- `lib/partial-key-recovery/target-normalizer.ts` (`normalizeTargetAddressInput`, `normalizePublicKeyInput`, `detectAndNormalizePubKeyOrTx`)
- `lib/partial-key-recovery/key-template.ts` (`parseKeyTemplate`)
- `store/wallets.ts` (`useWalletStore` own EVM address selector pattern matching `use-partial-key-recovery.ts`)

## Changed
- `lib/partial-key-recovery/multi-job-types.ts` (101 lines): added `readonly matchAddresses?: readonly string[]` to `MultiJobDefinition`.
- `lib/partial-key-recovery/multi-job-coordinator.ts` (194 lines): removed `!hasTarget` error in `startJob`, updated fallback message to `'Invalid job configuration'`, and forwarded `matchAddresses: hasTarget ? undefined : job.matchAddresses` to `startPartialKeyRecoveryPool(...)`.
- `components/vault/use-partial-key-multi-jobs.ts` (162 lines): derived `ownEvmAddresses` from `useWalletStore`, wrapped `toDefinition` in `useCallback` to pass `matchAddresses` when target is empty and `ownEvmAddresses.length > 0`, and exposed `ownWalletCount`.
- `components/vault/partial-key-multi-pair-card.tsx` (139 lines): added optional `ownWalletCount` prop (default `0`), returned `{ ok: true, label: ... }` for empty targets (`Optional (N own wallet(s))` or `Optional (scan only)`), and updated placeholder text.
- `components/vault/partial-key-multi-pair-panel.tsx` (110 lines): updated `canStartAll` to allow empty targets while blocking invalid templates and malformed non-empty targets, and passed `ownWalletCount={mj.ownWalletCount}`.
- `scripts/test-pkr-multi-job.ts` (186 lines): added section 4 testing empty-target `matchAddresses` match and empty-target scan-only completion.
- `scripts/test-pkr-multi-pair-ui.tsx` (94 lines): added assertions that empty targets display `Optional (` and keep Start/Start all enabled, and malformed non-empty target disables both.
- `package.json` (54 lines): bumped version `0.1.33` -> `0.1.35`.

## New
- None (code edits reused existing modules and tests).

## Literal evidence
```text
PASS budget: hardwareConcurrency - 1 (min 1)
PASS multi-job: maxConcurrent=2<=2, 3/3 isolated matches, queuing & checkpoints verified
PASS resume+stop+isolation: non-uniform stored shard ranges preserved, stop & target isolation verified
PASS empty-target: matchAddresses matched & scan-only job finished cleanly
ALL PKR MULTI-JOB COORDINATOR TESTS PASSED
EXIT_MJ:0

PASS empty-target UI: Optional label shown, Start & Start all enabled
PASS invalid-target UI: Start & Start all disabled for malformed non-empty target
PASS two-pair queue: Pair #1 running (1w split), Pair #2 queued under budget=1w
PASS stop all: both pairs cleanly transitioned to stopped
ALL MULTI-PAIR UI TESTS PASSED
EXIT_UI:0

EXIT_TYPECHECK:0
```

Line counts and SHA-256 checksums:
```text
  101 lib/partial-key-recovery/multi-job-types.ts
  194 lib/partial-key-recovery/multi-job-coordinator.ts
  162 components/vault/use-partial-key-multi-jobs.ts
  139 components/vault/partial-key-multi-pair-card.tsx
  110 components/vault/partial-key-multi-pair-panel.tsx
  186 scripts/test-pkr-multi-job.ts
   94 scripts/test-pkr-multi-pair-ui.tsx
   54 package.json
00a6ee891a97ec472530093de9f38d917c230a71a3858ec6e77994136f955e9c  lib/partial-key-recovery/multi-job-types.ts
d35b19ce3b9d7ea5bb91fdf8e6f1b35e4826b2d3072315e6f91d73d67f2b2777  lib/partial-key-recovery/multi-job-coordinator.ts
326685d6eb498452861b7e8d47364efca7e5d6c6e9664bc7428cea96037426be  components/vault/use-partial-key-multi-jobs.ts
07c78b8df62bf762191cfe2ea2a49081b184d6fd3c894f48f008efafe0f3a6d8  components/vault/partial-key-multi-pair-card.tsx
08207fb1e2f0274f9e88b7f926bf0e0a708ce591ecf4076652f00c1405b23e74  components/vault/partial-key-multi-pair-panel.tsx
123e32b1fc36d48be4e7c87f2b1d0c7bb92fb8876f6b120a10fd7c40f725bc0f  scripts/test-pkr-multi-job.ts
e8cf6b0f72ece5153d6e8ecceb4452cc53ca9060faa044b404446f3394527bf9  scripts/test-pkr-multi-pair-ui.tsx
2078b68b1b393fd0c6e024380044949376298f7b4ddb32478bbe84fd27ae29fc  package.json
```

`lint_applet`:
```text
Linting completed successfully
$ NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
```

`git diff --stat`:
```text
warning: Not a git repository. Use --no-index to compare two paths outside a working tree
EXIT_GIT:129
```

## Problems
- `/app/applet` is not a git repository, so `git diff --stat` exits `129`.
- Earlier `compile_applet` calls triggered a sandbox reset back to `v0.1.33` before returning; changes were re-applied cleanly and verified with `tsc --noEmit`, ESLint across all 4 dirs, and all unit/DOM tests. Build status is tracked in the follow-up check.

## Noticed
1. `lib/partial-key-recovery/multi-job-coordinator.ts` is at 194 lines (close to the 200-line cap); future additions should extract job-start wiring into a helper module.
2. `components/vault/use-partial-key-multi-jobs.ts` defines a local `isPub` regex in `toDefinition` instead of reusing `detectAndNormalizePubKeyOrTx` from `target-normalizer.ts`.
3. `next.config.ts` still sets `ignoreDuringBuilds` / `ignoreBuildErrors` (handled via `package.json` build script).

## Next step
- Integrate `lib/vanity-exclusions.ts` into the Vanity worker/UI (Part 2 of ROADMAP item 15) and run `git init` when ready so diffs are tracked.
