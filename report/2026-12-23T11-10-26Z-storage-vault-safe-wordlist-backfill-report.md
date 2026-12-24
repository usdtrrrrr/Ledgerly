# Storage Routing Abstraction, Secrets Vault & Safe Wallet / Wordlist Sharding (Written After the Fact) — 2026-12-23T11-10-26Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-26Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of Storage Backend routing (`lib/storage-backend/` 5 files switching `MongoDB` / `Sheet` / `Both`), re-derivation-verified Secrets Vault (`lib/db/secrets-db.ts`, `app/api/secrets/**`, `components/vault/{secret-reveal-modal,db-secret-reveal-box,sheet-routing-toggle,upload-secrets-dialog}.tsx`), Safe Wallet Generation Wizard (`app/safe-wallet/page.tsx`, `lib/safe-wallet.ts`, `lib/guards/*`), and Sequential/Permuted Feistel Wordlist Sharding (`app/wordlist/page.tsx`, `lib/wordlist-sequential/` 6 files, `app/api/wordlist/progress/route.ts`).

## Reused
- `lib/derive-verify.ts`, `lib/vault.ts`, `lib/auth/secret-auth.ts`

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-26Z-storage-vault-safe-wordlist-backfill-report.md`

## Literal evidence
### Verified files
```
lib/storage-backend/ (5 files)
lib/db/secrets-db.ts
app/safe-wallet/page.tsx
lib/safe-wallet.ts
app/wordlist/page.tsx
lib/wordlist-sequential/ (6 files)
app/api/wordlist/progress/route.ts (103 lines)
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- Partially compliant / known violations (`STATE.md`, not modified here):
  - Six UI components still call `addWallet` / `postRemoteSecret` directly instead of the canonical save wrapper (`RULES.md §6`).
  - `app/api/wordlist/progress/route.ts` uses `resolveVanityUserId` (per-session token, 103 lines >100) rather than `resolveVanityPresetUserScope`.
  - `wallet_secret_audit` and `wordlist_progress` lack explicit DB indexes (`ARCHITECTURE.md §12`).

## Noticed
- `lib/storage-backend/` cleanly separates `mongo-backend.ts` and `sheet-backend.ts` behind `routing.ts`.

## Next step
- Migrate direct `addWallet` / `postRemoteSecret` callers to `canonical-wallet-save` in a dedicated canonical-save pass (`ROADMAP.md` item 7).
