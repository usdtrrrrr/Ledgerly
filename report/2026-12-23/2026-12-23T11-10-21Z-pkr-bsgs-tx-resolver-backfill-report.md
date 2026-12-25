# Deterministic BSGS Solver & TX Public Key Resolver (Written After the Fact) — 2026-12-23T11-10-21Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-21Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of deterministic Baby-Step Giant-Step (BSGS) recovery (`<=32`-bit contiguous blanks, `<=65,536` baby steps), automatic engine selection (`linear` vs `bsgs` vs `kangaroo`), and EVM transaction public key recovery (`ecrecover` from raw signed transaction fields):
  - `lib/partial-key-recovery/bsgs-math.ts` (103 lines)
  - `lib/partial-key-recovery/bsgs-runner.ts` (196 lines)
  - `lib/partial-key-recovery/engine-selector.ts` (103 lines)
  - `lib/partial-key-recovery/public-key-resolver.ts` (170 lines)
  - `components/vault/use-tx-public-key-resolver.ts` (71 lines)

## Reused
- `lib/partial-key-recovery/target-normalizer.ts`
- `app/api/explorer/route.ts` / RPC endpoints for TX lookup

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-21Z-pkr-bsgs-tx-resolver-backfill-report.md`

## Literal evidence
### Current file verification & line counts
```
   103 lib/partial-key-recovery/bsgs-math.ts
   196 lib/partial-key-recovery/bsgs-runner.ts
   103 lib/partial-key-recovery/engine-selector.ts
   170 lib/partial-key-recovery/public-key-resolver.ts
    71 components/vault/use-tx-public-key-resolver.ts
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- No dedicated offline script test specifically exercising BSGS 32-bit search under `scripts/` was found (`kangaroo` has dedicated scripts; BSGS relies on engine unit checks & build/typecheck).

## Noticed
- BSGS cleanly caps baby-step table size (`<=65,536` entries) to prevent browser/worker memory exhaustion.

## Next step
- Add a focused offline unit test for `bsgs-runner.ts` on a synthetic 24-bit contiguous blank key if expanding solver coverage.
