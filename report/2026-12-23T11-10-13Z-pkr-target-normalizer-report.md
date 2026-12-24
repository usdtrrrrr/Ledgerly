# Shared Target / Public Key / TX Hash Normalizer — 2026-12-23T11-10-13Z

## What changed
- Added shared pure normalizer `lib/partial-key-recovery/target-normalizer.ts` (175 lines) accepting target EVM addresses, compressed (`02`/`03` + 64 hex) and uncompressed (`04` + 128 hex) secp256k1 public keys, and 64-hex TX hashes with or without `0x` and ignoring surrounding whitespace.
- Reused `parseSecp256k1PublicKey` inside `detectAndNormalizePubKeyOrTx` and replaced ad-hoc normalization across `public-key-resolver.ts`, `pool.ts`, `multi-job-coordinator.ts`, `history-builder.ts`, `history-sanitize.ts`, `history-storage.ts`, `history-grouping.ts`, `components/vault/use-tx-public-key-resolver.ts`, `components/vault/use-partial-key-recovery.ts`, and `components/vault/partial-key-recovery-target-bar.tsx`.
- Displayed detected input type or an explicit inline validation error in the target UI bar and prevented launch on invalid inputs; normalized history grouping keys so old `0x`/no-`0x`/mixed-case records group under one canonical target header.

## Reused
- `lib/partial-key-recovery/public-key-resolver.ts` (`parseSecp256k1PublicKey`)
- `lib/partial-key-recovery/index.ts`

## Changed
- `lib/partial-key-recovery/public-key-resolver.ts` (170 lines)
- `lib/partial-key-recovery/history-builder.ts` (67 lines)
- `lib/partial-key-recovery/history-sanitize.ts` (235 lines)
- `lib/partial-key-recovery/history-storage.ts` (229 lines)
- `lib/partial-key-recovery/pool.ts` (210 lines)
- `lib/partial-key-recovery/index.ts` (238 lines)
- `components/vault/partial-key-recovery-target-bar.tsx` (141 lines)
- `components/vault/use-tx-public-key-resolver.ts` (71 lines)
- `components/vault/use-partial-key-recovery.ts` (306 lines)

## New
- `lib/partial-key-recovery/target-normalizer.ts` (175 lines)
- `scripts/test-pkr-target-normalizer.ts`
- `report/2026-12-23T11-10-13Z-pkr-target-normalizer-report.md`

## Literal evidence
### Shared normalizer usage grep (`app/`, `components/`, `lib/`)
```
components/vault/use-partial-key-recovery.ts:89:  const addrCheck = useMemo(() => normalizeTargetAddressInput(targetAddress), [targetAddress])
components/vault/use-partial-key-recovery.ts:90:  const secondaryCheck = useMemo(() => detectAndNormalizePubKeyOrTx(txRes.targetTxHash || txRes.targetPublicKey), [txRes.targetTxHash, txRes.targetPublicKey])
components/vault/partial-key-recovery-target-bar.tsx:33:  const addrCheck = useMemo(() => normalizeTargetAddressInput(targetAddress), [targetAddress])
components/vault/partial-key-recovery-target-bar.tsx:35:  const secondaryCheck = useMemo(() => detectAndNormalizePubKeyOrTx(secondaryRaw), [secondaryRaw])
components/vault/partial-key-recovery-target-bar.tsx:95:                const detected = detectAndNormalizePubKeyOrTx(val)
lib/partial-key-recovery/history-builder.ts:4:import { normalizePublicKeyInput, normalizeTargetAddressInput, normalizeTxHashInput } from './target-normalizer'
lib/partial-key-recovery/pool.ts:10:import { normalizePublicKeyInput, normalizeTargetAddressInput } from './target-normalizer'
lib/partial-key-recovery/multi-job-coordinator.ts:16:import { normalizePublicKeyInput, normalizeTargetAddressInput } from './target-normalizer'
```

### `npx tsx scripts/test-pkr-target-normalizer.ts; echo "EXIT_NORM:$?"`
```
PASS address: 0x / no-0x / uppercase / surrounding spaces / empty / invalid
PASS pubkey: compressed 02/03, uncompressed 04, 0x/no-0x, spaces, invalid
PASS tx-hash: 0x/no-0x, uppercase, spaces, invalid
PASS auto-detect: distinguishes tx-hash, compressed pubkey, uncompressed pubkey, invalid
PASS grouping: mixed 0x/no-0x/case records collapse into 1 group with wallet label
ALL PKR TARGET NORMALIZER TESTS PASSED
EXIT_NORM:0
```

### `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

### SHA-256 checksum
```
eb74067f9971bc1a49ed45dfd16863527faffb07b71aa55208c453633e8259ef  lib/partial-key-recovery/target-normalizer.ts
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `history-sanitize.ts` (235 lines) and `pool.ts` (210 lines) remain slightly over the 200-line general cap and could be split in a dedicated cleanup.

## Next step
- Reuse `detectAndNormalizePubKeyOrTx` and `normalizeTargetAddressInput` for any future recovery input fields.
