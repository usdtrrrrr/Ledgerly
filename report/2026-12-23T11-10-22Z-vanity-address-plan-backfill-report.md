# Multi-Pattern Vanity Address Plan & Shared Plans (Written After the Fact) — 2026-12-23T11-10-22Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-22Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of the multi-pattern Vanity Address Plan subsystem (`lib/vanity-plan/` 12 modules, `lib/db/vanity-plans-db.ts`, `app/api/vanity/plans/route.ts`, `app/api/vanity/plans/[id]/route.ts`, and `app/vanity/page.tsx` integration):
  - Sources selectable own wallets from MongoDB (never fetching Google Sheets) plus validated pasted `0x` EVM addresses.
  - Enforces the 500-pattern plan cap and 9-position feasibility gate (`RULES.md §7`), deduplicates overlaps, encodes URL/share state (`config-codec.ts`), and persists 30-day TTL zero-secret snapshots in `vanity_shared_plans` guarded by `requirePlanRouteSession`.

## Reused
- `lib/auth/secret-auth.ts` (`authenticateSecretRoute` via `requirePlanRouteSession`)
- `lib/guards/vanity-validator.ts`

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-22Z-vanity-address-plan-backfill-report.md`

## Literal evidence
### Verified files in `lib/vanity-plan/` & API routes
```
lib/vanity-plan/address-input.ts
lib/vanity-plan/build-plan.ts
lib/vanity-plan/config-codec.ts
lib/vanity-plan/default-kinds.ts
lib/vanity-plan/index.ts
lib/vanity-plan/merge-plan.ts
lib/vanity-plan/overlap-dedupe.ts
lib/vanity-plan/quick-select.ts
lib/vanity-plan/row-filter.ts
lib/vanity-plan/slot-allocation.ts
lib/vanity-plan/slot-ordering.ts
lib/vanity-plan/types.ts
lib/db/vanity-plans-db.ts
app/api/vanity/plans/route.ts (44 lines)
app/api/vanity/plans/[id]/route.ts (33 lines)
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- None observed in build/lint/typecheck; TTL expiry depends on MongoDB TTL index on `vanity_shared_plans.expiresAt`.

## Noticed
- All modules under `lib/vanity-plan/` are cleanly decomposed into 12 single-responsibility files and routes sit well under 100 lines.

## Next step
- Keep `RULES.md §7` MongoDB-only wallet sourcing invariant enforced for future Address Plan updates.
