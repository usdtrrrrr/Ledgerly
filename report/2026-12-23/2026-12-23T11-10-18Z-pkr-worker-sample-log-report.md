# Partial Key Recovery Worker Sample Log (Blank-Position Chars) — 2026-12-23T11-10-18Z

## What changed
- Created `lib/partial-key-recovery/sample-format.ts` (48 lines) with `formatBlankPositionsHeader` and `diffFillInChars` (comparing each candidate's blank characters against the previous sample row).
- Reused `indexToFillIn` from `lib/partial-key-recovery/enumerator.ts` in `worker-runner.ts` so every sample progress event emits only the blank-position characters (`fillIn`), derived `address`, `offset`, and `timeMs` (never full keys).
- Created `components/vault/partial-key-recovery-sample-row.tsx` (105 lines, within 80–150) highlighting changed blank characters, toggling full address reveal + clipboard copy on tap, and cleaning up its copy-reset timer on unmount; integrated into `partial-key-recovery-worker-card.tsx` (130 lines) and `partial-key-recovery-activity-log.tsx`.
- Enforced memory-only retention (`0` `localStorage`/`sessionStorage`/`indexedDB`/`fetch`/`console` calls in the sample log pipeline) and preserved the `<=4 updates/s` UI flush cap.

## Reused
- `lib/partial-key-recovery/enumerator.ts` (`indexToFillIn`)
- `lib/partial-key-recovery/worker-log.ts`
- `components/vault/use-partial-key-recovery-log.ts`
- `components/vault/partial-key-recovery-worker-card.tsx`
- `components/vault/partial-key-recovery-activity-log.tsx`

## Changed
- `lib/partial-key-recovery/worker-types.ts` (111 lines)
- `lib/partial-key-recovery/worker-log-types.ts` (106 lines)
- `lib/partial-key-recovery/worker-runner.ts` (104 lines)
- `lib/partial-key-recovery/worker-log.ts` (230 lines)
- `lib/partial-key-recovery/index.ts` (238 lines)
- `components/vault/use-partial-key-recovery-log.ts` (161 lines)
- `components/vault/use-partial-key-recovery.ts` (306 lines)
- `components/vault/partial-key-recovery-activity-log.tsx` (170 lines)
- `components/vault/partial-key-recovery-worker-card.tsx` (130 lines)

## New
- `lib/partial-key-recovery/sample-format.ts` (48 lines)
- `components/vault/partial-key-recovery-sample-row.tsx` (105 lines)
- `scripts/test-pkr-worker-sample-log.tsx`
- `report/2026-12-23T11-10-18Z-pkr-worker-sample-log-report.md`

## Literal evidence
### `npx tsx scripts/test-pkr-worker-sample-log.tsx; echo "EXIT_LOG:$?"`
```
PASS contiguous: header="Blanks: pos 60–63", fillIn="ffff" (4 chars) -> 0xa10d211fac606a795b650fbe8783e62aba143610 at #65535
PASS scattered: header="Blanks: pos 4, 12, 60–61", fillIn="ffff" (4 chars) -> 0xb5a46144239869f541b6b657aea1ed82837ebec9 at #65535
PASS diffFillInChars: highlights changed positions only
PASS UI: blank positions header, changed char highlights, tap/copy full address verified
PASS memory-only: zero localStorage/sessionStorage/indexedDB/fetch/console in sample log pipeline
ALL WORKER SAMPLE LOG TESTS PASSED
EXIT_LOG:0
```

### `npm run typecheck; echo "EXIT_TYPECHECK:$?"`
```
> ledgerly@0.1.26 typecheck
> tsc --noEmit
EXIT_TYPECHECK:0
```

### `npm run lint; echo "EXIT_LINT:$?"`
```
> ledgerly@0.1.26 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0
```

### `npm run build; echo "EXIT_BUILD:$?"`
```
✓ Compiled successfully in 59s
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

### SHA-256 checksums & line counts
```
2349ba0b98b6f8c892f9053b8c2dc7d98db27f5c212fbc81ffa54d4b01e4a369  lib/partial-key-recovery/sample-format.ts (48 lines)
3027b110f52798326166fc7e3a4c13a68d5e6a9ae79de55196f048120ac0abdb  components/vault/partial-key-recovery-sample-row.tsx (105 lines)
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `worker-log.ts` (230 lines) and `partial-key-recovery-activity-log.tsx` (170 lines) sit slightly over 200 / 150 lines respectively; the new row component (`partial-key-recovery-sample-row.tsx`, 105 lines) and worker card (`partial-key-recovery-worker-card.tsx`, 130 lines) are strictly within 80–150 lines.

## Next step
- Test in browser on `/recover` during an active linear/BSGS scan to visually inspect mobile wrapping of scattered blank headers.
