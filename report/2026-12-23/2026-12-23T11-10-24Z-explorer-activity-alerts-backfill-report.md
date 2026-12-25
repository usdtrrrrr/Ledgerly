# Explorer Proxy, Activity Feed & Wallet Alerts (Written After the Fact) — 2026-12-23T11-10-24Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-24Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of the Etherscan V2 explorer proxy (`lib/explorer-proxy.ts`, `app/api/explorer/route.ts` 96 lines), multi-chain Activity feed (`app/activity/page.tsx`, `lib/activity-*.ts`), and Wallet Balance Alerts + Weekly Digest (`lib/db/alerts-db.ts`, `lib/db/alerts-digest.ts`, `components/vault/alerts-panel.tsx`, `app/api/alerts/route.ts` 98 lines, `app/api/cron/alerts/route.ts` 25 lines).

## Reused
- `lib/chains/registry-data.ts` (20 chains)
- `lib/auth/secret-auth.ts`

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-24Z-explorer-activity-alerts-backfill-report.md`

## Literal evidence
### Verified files
```
app/activity/page.tsx
app/api/explorer/route.ts
app/api/alerts/route.ts
app/api/cron/alerts/route.ts
components/vault/alerts-panel.tsx
lib/explorer-proxy.ts
lib/db/alerts-db.ts
lib/db/alerts-digest.ts
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- Missing cascade deletion (known gap, not modified): `POST /api/addresses/bulk-delete` does not cascade-delete orphaned `wallet_alert_rules` rows (`ARCHITECTURE.md §12`).
- Live explorer queries require `ETHERSCAN_API_KEY` for covered chains (otherwise RPC fallback / coverage mode applies).

## Noticed
- All three routes (`explorer`, `alerts`, `cron/alerts`) are now handler-protected by `authenticateSecretRoute()` and under 100 lines.

## Next step
- Cascade-delete `wallet_alert_rules` during bulk wallet deletion when addressing `ROADMAP.md` item 10.
