# Partial Key Recovery Stage-Profile Speedup Report (`v0.1.30`)

- Timestamp (UTC): `2026-12-24T06-59-24Z`
- Version: `0.1.30` (superseded by `0.1.31` in the same session)
- Git status: `/app/applet` is not a git repository (`git diff --stat` unavailable).

## Root Cause
Profiling the Partial Key Recovery worker by stage against Vanity's raw batched-affine pipeline (`46k–48k addr/s` Node, `69k–87k addr/s` Bun) revealed two bottlenecks:
1. **Duplicate math loops**: `batch-affine-math.ts` duplicated `stepAffineStrideBatch` and `digestToAddressLower` instead of reusing `lib/vanity-batch-affine.ts` and `lib/vanity-byte-matcher.ts`.
2. **Per-block scalar multiplication**: On scattered/isolated-last-nibble patterns, `batch-stepper.ts` invoked `BASE_POINT.multiply` per block (`anchorMuls=2048`, `48.2%` / `23.599 µs` per key in Node `tsx`). Meanwhile raw `BASE_POINT.multiply.toAffine` ran at `2,539 ops/s` (`viem` `privateKeyToAddress`: `1,763 ops/s`), matching the reported `~2,932 keys/s` symptom.

## Changes & SHA-256 Checksums
- `lib/vanity-batch-affine.ts` (`879ef9e6ef329b690e3a00cdf7f4273d29df74698f35503e0272a7f7b4f3b158`): generalized `stepAffineBatch256` into shared `stepAffineTableBatch`, added `buildNormalizedAffineTable` and `addAffinePoints`.
- `lib/partial-key-recovery/batch-affine-math.ts` (`18c85bc5c33cd9542ddc6832ea21599d9b9fc1f396efbbbe6865740e68689352`): replaced duplicate loops with `buildPkrAffinePlan` reusing Vanity's `GENERATOR_AFFINE_TABLE`, `buildNormalizedAffineTable`, and `digestToAddressLowerBody`.
- `lib/partial-key-recovery/batch-stepper.ts` (`c39b5b7cc2d6fb2073d2d3fde6955dadf316abb38c604b3049e96b462793d14a`): switched to `stepAffineTableBatch` and O(1) `advanceToNextBlock()` carry-delta affine addition (zero `BASE_POINT.multiply` between blocks), retaining `scalar=0`/`CURVE_N` fallback and `viem` match verification.
- `lib/partial-key-recovery/worker.ts` (`ffd585d510e348b66fdccd2892dbfeb5a60c4f3cdc0ea043034e3fe97aa09cbb`): increased `BATCH_SIZE` from `2048` to `4096`.
- `scripts/test-pkr-perf-and-offsets.ts` (`61e09928704dee8bb7333030bf57baef7bba19b46627eaabe6b4b22c4a64b087`): verifies synthetic known keys at first, middle, and last offsets across contiguous nibble, scattered nibble, byte, single-nibble, scalar=0 boundary, and mid-block unaligned Resume.

## Before / After Benchmarks (Same Machine)

### Node (`tsx`) Stage Profile
- Vanity raw batched-affine: `47,412 addr/s` (pointAdd `5.249 µs`, keccak `14.049 µs`) -> `46,690 addr/s` (pointAdd `5.292 µs`, keccak `14.210 µs`)
- PKR `trailing-5-contiguous`: `49,850 keys/s` (`anchorMuls=1`, pointAdd `3.597 µs`, keccak `14.122 µs`) -> `50,465 keys/s` (`anchorSyncs=1`, pointAdd `3.386 µs`, keccak `13.746 µs`, carryAdv `0.430 µs`)
- PKR `scattered-isolated-last`: `20,443 keys/s` (`anchorMuls=2048` / `48.2%` / `23.599 µs`, pointAdd `8.182 µs`) -> **`51,354 keys/s`** (`anchorSyncs=2` / `0.1%` / `0.018 µs`, pointAdd `3.400 µs`, carryAdv `0.371 µs`) — **2.51× speedup**
- Baselines: raw `BASE_POINT.multiply.toAffine` `2,539 ops/s` (`393.9 µs/op`); `viem` `privateKeyToAddress` `1,763 ops/s`.

### Bun Sync Stepper & Real Web Worker
- Vanity raw sync: `69,479` -> `69,806 addr/s` (`75,987–87,774` warmed)
- PKR `trailing-5` sync: `80,844` -> `83,939 keys/s` (`90,899` warmed)
- PKR `scattered-5` sync: `34,639` -> **`82,851 keys/s`** (`85,320` warmed) — **2.39× speedup**
- PKR `scattered-3-byte` sync: `75,606` -> `91,708 keys/s`
- Real Web Worker `trailing-5` (1w): `60,508` -> `56,930 keys/s`
- Real Web Worker `scattered-5` (1w): `24,915` -> **`60,520 keys/s`** — **2.43× speedup**

## Verification
- Tests (`test-pkr-perf-and-offsets.ts`, `test-vanity-batch-inversion.ts`, `test-partial-key-recovery.ts`, `test-partial-key-recovery-worker.ts`, `test-pkr-multi-job.ts`, `test-pkr-worker-sample-log.tsx`, `test-partial-key-recovery-ui.tsx`): all exit `0`.
- `npm run typecheck`: `EXIT_TYPECHECK:0`.
- `eslint` (per-directory): `app`, `components`, `lib`, `scripts` all exit `0`.
- Final production build verified via `compile_applet`: `Build succeeded - the applet is compiled` (after bumping to `0.1.31`).
