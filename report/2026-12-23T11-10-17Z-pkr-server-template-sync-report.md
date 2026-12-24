# Partial Key Recovery Server Template Sync & Migration — 2026-12-23T11-10-17Z

## What changed
- Removed the `"Save template on this device"` checkbox and local-device warning from `components/vault/partial-key-recovery-resume-strip.tsx` (131 lines) and `lib/partial-key-recovery/history-storage.ts`.
- Added `lib/partial-key-recovery/template-sync.ts` (96 lines) to save templates through `/api/secrets/recovery-templates/[runId]`, fetch on Resume from any device, upload any legacy `PKR_TEMPLATES_KEY` entries once then clear both `PKR_TEMPLATES_KEY` and `PKR_SAVE_TEMPLATES_KEY` from browser storage, and expose `"Not synced"` on failed template/history sync.
- Enforced 5-minute active-elsewhere Resume locking (`isRunActiveElsewhereRecently`) and monotonic `updatedAt` checkpoint merging (`mergeRecoveryHistory`) so older checkpoints never overwrite newer remote state.

## Reused
- `lib/partial-key-recovery/history-storage.ts`
- `lib/partial-key-recovery/history-sync.ts`
- `components/vault/use-partial-key-recovery-history.ts`
- `components/vault/partial-key-recovery-resume-strip.tsx`

## Changed
- `lib/partial-key-recovery/history-storage.ts` (229 lines)
- `lib/partial-key-recovery/history-sync.ts` (141 lines)
- `lib/partial-key-recovery/index.ts` (238 lines)
- `components/vault/use-partial-key-recovery-history.ts` (152 lines)
- `components/vault/use-partial-key-recovery.ts` (306 lines)
- `components/vault/partial-key-recovery-resume-strip.tsx` (131 lines)
- `scripts/test-partial-key-recovery-history.tsx`

## New
- `lib/partial-key-recovery/template-sync.ts` (96 lines)
- `scripts/test-pkr-two-client-resume.ts`
- `report/2026-12-23T11-10-17Z-pkr-server-template-sync-report.md`

## Literal evidence
### Search output for `PKR_TEMPLATES_KEY`, `PKR_SAVE_TEMPLATES_KEY`, `saveTemplatesToDevice`, `"Save template on this device"`
```
lib/partial-key-recovery/index.ts:138:  PKR_SAVE_TEMPLATES_KEY,
lib/partial-key-recovery/index.ts:139:  PKR_TEMPLATES_KEY,
lib/partial-key-recovery/history-storage.ts:16:export const PKR_SAVE_TEMPLATES_KEY = 'ledgerly:partial-key-recovery:save-templates:v1'
lib/partial-key-recovery/history-storage.ts:17:export const PKR_TEMPLATES_KEY = 'ledgerly:partial-key-recovery:templates:v1'
lib/partial-key-recovery/history-storage.ts:200:    storage.removeItem(PKR_TEMPLATES_KEY)
lib/partial-key-recovery/history-storage.ts:201:    storage.removeItem(PKR_SAVE_TEMPLATES_KEY)
lib/partial-key-recovery/history-storage.ts:211:    const raw = storage.getItem(PKR_TEMPLATES_KEY)
```
*(Zero UI references to `"Save template on this device"` or `saveTemplatesToDevice`; legacy keys are only read once for migration and removed.)*

### `npx tsx scripts/test-pkr-two-client-resume.ts; echo "EXIT_2C:$?"`
```
PASS client A: saved template via /api/secrets/recovery-templates/run-a-1
PASS client B: loaded template from server, blocked active <5m Resume, allowed >=5m Stale Resume
PASS monotonic checkpoint: older local checkpoint never overwrites newer remote
PASS migration: uploaded existing local template once and cleared localStorage keys
PASS failed save: returns false so UI marks run as Not synced
ALL TWO-CLIENT RESUME TESTS PASSED
EXIT_2C:0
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
1f64bea138bdd7bd25f60f30442aacef73a99da7d76d794eb4ec5933ad82d610  lib/partial-key-recovery/template-sync.ts
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `history-storage.ts` remains 229 lines (down from 247 lines in `STATE.md`, still slightly over 200).

## Next step
- Exercise two-browser resume against live MongoDB (`MONGODB_URI` configured) during deployment verification.
