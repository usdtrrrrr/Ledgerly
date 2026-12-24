# Grouped & Distinguishable Partial Key Recovery History — 2026-12-23T11-10-14Z

## What changed
- Added `lib/partial-key-recovery/history-grouping.ts` (163 lines) to group recovery runs by canonical `targetAddress` (falling back to normalized public key or TX hash), resolve matching wallet labels from `wallets` (`store/wallets.ts`), and format short target addresses plus metrics (blanks, offset, percent tested, tested count, engine, workers, matches, elapsed, date).
- Extracted row UI into `components/vault/partial-key-recovery-history-row.tsx` (121 lines) inside `components/vault/partial-key-recovery-history-panel.tsx` (140 lines), both within 80–150 lines.
- Shows `"Running here"` only for the active tab's `liveRunId`; renders `"Stale"` (display-only) for other `"running"` records inactive for >=5 minutes while keeping filter tabs, search, Resume, and Re-run intact and synced payloads unchanged.

## Reused
- `store/wallets.ts` (wallet label lookup via props from `partial-key-recovery-panel.tsx`)
- `components/vault/partial-key-recovery-history-panel.tsx`
- `components/vault/partial-key-recovery-panel.tsx`

## Changed
- `components/vault/partial-key-recovery-history-panel.tsx` (140 lines)
- `components/vault/partial-key-recovery-panel.tsx` (214 lines)
- `lib/partial-key-recovery/index.ts` (238 lines)
- `scripts/test-partial-key-recovery-history.tsx`

## New
- `lib/partial-key-recovery/history-grouping.ts` (163 lines)
- `components/vault/partial-key-recovery-history-row.tsx` (121 lines)
- `report/2026-12-23T11-10-14Z-pkr-grouped-history-report.md`

## Literal evidence
### `npx tsx scripts/test-partial-key-recovery-history.tsx; echo "EXIT_HIST:$?"`
```
PASS case 1: exact per-shard offsets and lowest unfinished nextStartIndex verified
PASS case 2: masked preview and server history payload strip rawTemplate and privateKey
PASS case 3: legacy local template keys read once and cleared completely
PASS case 4: mergeRecoveryHistory preserves furthest valid BigInt offset per shard
PASS case 5: Resume Strip shows server template message and clear action
PASS case 6: grouped panel renders wallet label, short address, Running here, Stale, 5m Resume block, metrics, Not synced, and removes checkbox
PASS case 7: filter tabs, search, and delete work with grouped history
PASS case 8: older local checkpoint skipped when remote updatedAt is newer
ALL PKR HISTORY TESTS PASSED
EXIT_HIST:0
```

### `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

### SHA-256 checksums
```
a91b8cea0f7b14c7b372520a71a786ee0e9d778d7d90513c620f7829f1927663  lib/partial-key-recovery/history-grouping.ts
82eac05125e44b087717d69b9de56602e16c7c2db529172bd369883dd99923bf  components/vault/partial-key-recovery-history-row.tsx
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `components/vault/partial-key-recovery-panel.tsx` (214 lines) was pre-existing above 150 lines; keeping group/row logic in `history-grouping.ts` and `partial-key-recovery-history-row.tsx` kept new UI components inside 80–150 lines.

## Next step
- Reuse `groupRecoveryHistoryRuns` if a multi-job history summary view is later added.
