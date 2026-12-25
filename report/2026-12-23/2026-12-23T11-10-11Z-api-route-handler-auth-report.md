# API Route Handler Auth Defense-in-Depth — 2026-12-23T11-10-11Z

## What changed
- Added explicit in-handler `authenticateSecretRoute(req)` checks returning `503` (unset `SITE_PASSCODE`) or `401` (missing/invalid/revoked cookie or Bearer token) to `app/api/explorer/route.ts`, `app/api/ai/route.ts`, `app/api/market/route.ts`, `app/api/market/klines/route.ts`, and `app/api/market/macro/route.ts` (all under 100 lines).
- Extended `scripts/test-fail-closed-auth.ts` to verify fake `Authorization: Bearer` headers pass middleware forwarding (`200` on `/api/explorer`) yet fail closed with `401` inside all five handlers, and pass (`200`/`400`) with a valid session.
- Audited all 34 `route.ts` endpoints: **29** are handler-guarded (`authenticateSecretRoute` or `requirePlanRouteSession`); **5** are intentionally public/auth-bootstrap (`/api/health`, `/api/version`, `/api/auth`, `/api/auth/session`, `/api/auth/logout`).

## Reused
- `lib/auth/secret-auth.ts` (`authenticateSecretRoute`)
- `app/api/settings/route.ts` (handler pattern)
- `scripts/test-fail-closed-auth.ts`

## Changed
- `app/api/explorer/route.ts` (96 lines)
- `app/api/ai/route.ts` (62 lines)
- `app/api/market/route.ts` (27 lines)
- `app/api/market/klines/route.ts` (65 lines)
- `app/api/market/macro/route.ts` (23 lines)
- `scripts/test-fail-closed-auth.ts`
- `package.json` (`0.1.26` verified)

## New
- `report/2026-12-23T11-10-11Z-api-route-handler-auth-report.md`

## Literal evidence
### Auth grep across `app/api/`
```
app/api/address-book/route.ts (81 lines) -> Guarded (authenticateSecretRoute)
app/api/addresses/bulk-delete/route.ts (63 lines) -> Guarded (authenticateSecretRoute)
app/api/addresses/bulk/route.ts (29 lines) -> Guarded (authenticateSecretRoute)
app/api/addresses/check-batch/route.ts (55 lines) -> Guarded (authenticateSecretRoute)
app/api/addresses/route.ts (122 lines) -> Guarded (authenticateSecretRoute)
app/api/ai/route.ts (62 lines) -> Guarded (authenticateSecretRoute)
app/api/alerts/route.ts (98 lines) -> Guarded (authenticateSecretRoute)
app/api/auth/logout/route.ts (20 lines) -> Intentionally public (session logout)
app/api/auth/route.ts (104 lines) -> Intentionally public (login/OTT redemption; fail-closed 503/401 internally)
app/api/auth/session/route.ts (38 lines) -> Intentionally public (session verify; fail-closed 503/401 internally)
app/api/cron/alerts/route.ts (25 lines) -> Guarded (authenticateSecretRoute)
app/api/explorer/route.ts (96 lines) -> Guarded (authenticateSecretRoute)
app/api/health/route.ts (10 lines) -> Intentionally public (health probe)
app/api/lists/route.ts (61 lines) -> Guarded (authenticateSecretRoute)
app/api/market/klines/route.ts (65 lines) -> Guarded (authenticateSecretRoute)
app/api/market/macro/route.ts (23 lines) -> Guarded (authenticateSecretRoute)
app/api/market/route.ts (27 lines) -> Guarded (authenticateSecretRoute)
app/api/portfolio/snapshots/route.ts (72 lines) -> Guarded (authenticateSecretRoute)
app/api/recover/history/route.ts (212 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/[id]/route.ts (86 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/batch/route.ts (58 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/bulk/route.ts (94 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/recovery-templates/[runId]/route.ts (96 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/route.ts (95 lines) -> Guarded (authenticateSecretRoute)
app/api/secrets/status/route.ts (45 lines) -> Guarded (authenticateSecretRoute)
app/api/settings/route.ts (92 lines) -> Guarded (authenticateSecretRoute)
app/api/sheet-store/route.ts (41 lines) -> Guarded (authenticateSecretRoute)
app/api/vanity/matches/route.ts (67 lines) -> Guarded (authenticateSecretRoute)
app/api/vanity/plans/[id]/route.ts (33 lines) -> Guarded (requirePlanRouteSession -> authenticateSecretRoute)
app/api/vanity/plans/route.ts (44 lines) -> Guarded (requirePlanRouteSession -> authenticateSecretRoute)
app/api/vanity/presets/route.ts (107 lines) -> Guarded (authenticateSecretRoute)
app/api/vanity/runs/route.ts (75 lines) -> Guarded (authenticateSecretRoute)
app/api/version/route.ts (59 lines) -> Intentionally public (build metadata)
app/api/wordlist/progress/route.ts (103 lines) -> Guarded (authenticateSecretRoute)
```

### `npx tsx scripts/test-fail-closed-auth.ts; echo "EXIT_AUTH:$?"`
```
=== 1. SITE_PASSCODE unset (expect 503) ===
GET /api/explorer -> 503
POST /api/ai -> 503
GET /api/market -> 503
GET /api/market/klines -> 503
GET /api/market/macro -> 503
...
=== 2. Missing/invalid session or Bearer (expect 401) ===
GET /api/explorer (fake bearer) -> 401
POST /api/ai (fake bearer) -> 401
GET /api/market (fake bearer) -> 401
GET /api/market/klines (fake bearer) -> 401
GET /api/market/macro (fake bearer) -> 401
middleware /api/explorer (fake bearer) -> 200 (forwarded; route rejects 401)
...
=== 3. Valid login (expect 200) ===
valid session: explorer=200, ai(null)=400, market=200, klines=200, macro=200
ALL FAIL-CLOSED AUTH CHECKS PASSED
EXIT_AUTH:0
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
c5e1e88532831d73f46c328b3185ea69f238bfc2557274cec6ea6112572153db  app/api/explorer/route.ts
7f305bdf6677b16f7d2470b16606e15239a0bfe4bf2bd5a65e2a6cb5c3922f59  app/api/ai/route.ts
605c14b9eda14166d6a32edad0ed0e2da67f2a16638802de16c611aabc6e965d  app/api/market/route.ts
48a705731d503b0ab2d9f9489943a72a7dcd946c3dc5654eba2ec325101e1099  app/api/market/klines/route.ts
072e51f84cfd6a0d67657fde864d9c05da6652ad7b80b0b77664ce282d001e2f  app/api/market/macro/route.ts
```

## Problems
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `middleware.ts` forwards any `Authorization: Bearer ...` header on `/api/*` so route handlers can validate it against MongoDB sessions; keeping `authenticateSecretRoute()` mandatory in every non-public API handler prevents accidental exposure if middleware matching ever changes.
- `/api/ai` (`POST`) returned `400` on `null` body after passing auth; live Gemini invocation requires `GEMINI_API_KEY`.
- `app/api/vanity/presets/route.ts` (107 lines) and `app/api/wordlist/progress/route.ts` (103 lines) slightly exceed 100 lines.

## Next step
- Keep `authenticateSecretRoute()` as the first check on all new non-public `app/api/**/route.ts` handlers.
