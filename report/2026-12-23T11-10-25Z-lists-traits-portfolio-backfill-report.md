# Named Wallet Lists, Address Book, Address Traits & Portfolio Snapshots (Written After the Fact) — 2026-12-23T11-10-25Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-25Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of Named Wallet Lists (`app/api/lists/route.ts`, `lib/db/lists-db.ts`, `lib/named-lists.ts`, `lib/validations/lists.ts`), Address Book (`app/api/address-book/route.ts`), Address Traits cohort/drift analytics (`lib/address-traits/` 9 files), and Daily Portfolio Valuation Snapshots (`app/api/portfolio/snapshots/route.ts`, `lib/portfolio.ts`).

## Reused
- `lib/db/mongo.ts`
- `store/wallets.ts`

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-25Z-lists-traits-portfolio-backfill-report.md`

## Literal evidence
### Verified files
```
app/api/lists/route.ts (61 lines)
app/api/address-book/route.ts (81 lines)
app/api/portfolio/snapshots/route.ts (72 lines)
lib/db/lists-db.ts
lib/named-lists.ts
lib/portfolio.ts
lib/address-traits/ (9 files)
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- Known violation (not modified): `lib/named-lists.ts:13` imports `useWalletStore` from `@/store/wallets`, breaking `RULES.md §4` (`lib` must not import `store`).
- Known gap (not modified): `POST /api/addresses/bulk-delete` does not cascade-delete `wallet_list_members`.

## Noticed
- All three API routes (`lists`, `address-book`, `portfolio/snapshots`) are under 100 lines and protected by `authenticateSecretRoute()`.

## Next step
- Move `store/wallets.ts` dependency out of `lib/named-lists.ts` when refactoring `RULES.md §4` violations.
