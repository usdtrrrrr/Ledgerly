# Fail-Closed Rate Limiter & Dev Server Cache Recovery Report

Generated: `2026-12-24T07-20-29Z`
App version: `0.1.31` -> `0.1.32` (`package.json`)

## What changed
- Fixed the fail-open rate limiter in `lib/auth/secret-auth.ts`:
  - Replaced boolean `checkSecretRateLimit()` (which caught any MongoDB error and returned `true`, and also returned `true` when `findOneAndUpdate` returned `null`) with a tri-state `SecretRateLimitStatus = 'allowed' | 'limited' | 'unavailable'`.
  - On MongoDB connection failure, `findOneAndUpdate` failure, or missing/non-numeric `count`, `checkSecretRateLimit()` now returns `'unavailable'` (fail-closed).
  - Added `createRateLimitRejectionResponse(status, options?)` returning:
    - `429` with `'Rate limit exceeded'` for `'limited'`
    - `503` with `'Rate limiter unavailable'` for `'unavailable'`
    - Supports `includeOkFalse: true` (`{ ok: false, error }`) for `/api/vanity/plans` and `headers` (`NO_STORE_HEADERS`) for `/api/secrets/recovery-templates/[runId]` and `/api/secrets/recovery-blocks/[runId]`, preserving every route's existing error envelope and headers without leaking internal DB errors.
- Updated all 7 callers (10 route handlers), preserving all existing rate limits verbatim:
  - `app/api/vanity/plans/route.ts`: `POST` (`60/m`, `{ ok: false, error }`)
  - `app/api/secrets/route.ts`: `POST` (`60/m`)
  - `app/api/secrets/bulk/route.ts`: `POST` (`120/m`)
  - `app/api/secrets/batch/route.ts`: `POST` (`120/m`)
  - `app/api/secrets/[id]/route.ts`: `GET` (`60/m`), `PATCH` (`30/m`)
  - `app/api/secrets/recovery-templates/[runId]/route.ts`: `PUT`/`POST` (`60/m`, `NO_STORE_HEADERS`), `GET` (`60/m`, `NO_STORE_HEADERS`)
  - `app/api/secrets/recovery-blocks/[runId]/route.ts`: `GET` (`120/m`, `NO_STORE_HEADERS`), `POST` (`180/m`, `NO_STORE_HEADERS`)
- Added Bun test suite `scripts/test-secret-rate-limit.ts` covering direct unit checks (`allowed`, boundary, `limited`, connect failure, update failure, null doc), helper response envelopes/headers, and all 10 authenticated route handlers.
- Updated `scripts/test-recovery-templates-auth.ts` and `scripts/test-recovery-blocks-claim.ts`, which previously only reached `400` validation when `MONGODB_URI` was unset because the rate limiter failed open. They now assert `503` fail-closed rejection when `MONGODB_URI` is unset and `400` validation when `MONGODB_URI` is configured.
- Cleared stale `.next` build artifacts (caused by `next build` colliding with a running `next dev`, producing `SegmentViewNode`, `__webpack_modules__[moduleId] is not a function`, and `Cannot find module './5611.js'`) and restarted the dev server cleanly.
- Bumped `package.json` patch version `0.1.31` -> `0.1.32` per `RULES.md §10`.

## Reused
- `lib/auth/secret-auth.ts` (extended in place; matches `authenticateSecretRoute` fail-closed `503` convention)
- `lib/db/mongo.ts` (`getRateLimitsCollection()` unchanged)
- `scripts/test-fail-closed-auth.ts`, `scripts/test-recovery-templates-auth.ts`, `scripts/test-recovery-blocks-claim.ts`

## Changed
- `lib/auth/secret-auth.ts` (`117` lines, SHA-256 `3cca895d7b5ebdbdcb027ccb4bdece86fc663e8308ccccdf589b8325a33a0aa1`)
- `app/api/vanity/plans/route.ts` (`44` lines, SHA-256 `55cf07aa771bf1843557671276a3bc8fe0cba479a7c86df58af3b7742d3939b8`)
- `app/api/secrets/route.ts` (`94` lines, SHA-256 `3380eacb04591111b434a63f6b474b5e915476533da23ac62805295f0ea04e32`)
- `app/api/secrets/bulk/route.ts` (`93` lines, SHA-256 `c9d352b72e265758336e1448ea52c257122f1013b2e5d6dd370ea952108c50e3`)
- `app/api/secrets/batch/route.ts` (`57` lines, SHA-256 `e044b583eac155fd3bd6484cf7e0d5caacdeb4801ae125066bfcc8b3b6118a4a`)
- `app/api/secrets/[id]/route.ts` (`88` lines, SHA-256 `2c267b0bb172ad63dc283ba7cc1c831caff7cc914c3eb9a76972612a26f9ac3b`)
- `app/api/secrets/recovery-templates/[runId]/route.ts` (`94` lines, SHA-256 `5404612cae6d6fd36705580abd606902cbf71b9fda2fd5f49287dd245cc6ac08`)
- `app/api/secrets/recovery-blocks/[runId]/route.ts` (`93` lines, SHA-256 `5e9889c03e00bfd6acdcb4b631bdb44e6346907330cbb8662b4a05a5857d2553`)
- `scripts/test-recovery-templates-auth.ts` (`100` lines, SHA-256 `466539bb30d3d7fd3b290e0e42dbf556540b5909e2096331382bec4130eb19bc`)
- `scripts/test-recovery-blocks-claim.ts` (`166` lines, SHA-256 `fee3ffbb46b767c69272a976e800aade7382b3b6a0ad99cb74adfa60e183fda3`)
- `package.json` (`0.1.31` -> `0.1.32`, SHA-256 `c1caca8a27005ed6dd45302071fc70c8d8ffceb2885a3427aea7be56f1798aec`)
- `ARCHITECTURE.md`, `STATE.md` (documentation updates)

## New
- `scripts/test-secret-rate-limit.ts` (`202` total lines / `< 200` code lines, SHA-256 `99c9f3f1a0292e2372558dccb5739d922e1fb54009417080d634981ef76e638c`)

## Literal evidence

### BEFORE search (`checkSecretRateLimit|secret-auth|rate_limits`)
```text
./lib/vanity-preset-db-helpers.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./lib/db/mongo.ts:162:  const col = db.collection<RateLimitDocument>('rate_limits')
./lib/db/mongo.ts:166:        col.createIndex({ key: 1 }, { unique: true, name: 'idx_rate_limits_key_unique' }),
./lib/db/mongo.ts:167:        col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'idx_rate_limits_expiresAt_ttl' }),
./lib/db/vanity-plans-db.ts:6:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./lib/auth/secret-auth.ts:1:// lib/auth/secret-auth.ts — Hard gate 503 auth verifier, login middleware validator, and IP rate limiter
./lib/auth/secret-auth.ts:28:export const checkSecretRateLimit = async (ip: string, maxPerMinute: number = 30): Promise<boolean> => {
./scripts/test-fail-closed-auth.ts:24:import { authenticateSecretRoute } from '../lib/auth/secret-auth'
./app/api/explorer/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/market/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/market/klines/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/market/macro/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/wordlist/progress/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/address-book/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/auth/route.ts:4:import { getClientIp } from '@/lib/auth/secret-auth'
./app/api/vanity/plans/route.ts:4:import { checkSecretRateLimit, getClientIp } from '@/lib/auth/secret-auth'
./app/api/vanity/plans/route.ts:18:    const allowed = await checkSecretRateLimit(getClientIp(req), 60)
./app/api/vanity/runs/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/vanity/matches/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/vanity/presets/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/lists/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/secrets/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/route.ts:24:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 60))) {
./app/api/secrets/bulk/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/bulk/route.ts:22:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 120))) {
./app/api/secrets/recovery-templates/[runId]/route.ts:4:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/recovery-templates/[runId]/route.ts:31:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 60))) {
./app/api/secrets/recovery-templates/[runId]/route.ts:64:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 60))) {
./app/api/secrets/status/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/secrets/batch/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/batch/route.ts:15:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 120))) {
./app/api/secrets/[id]/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/[id]/route.ts:27:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 60))) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
./app/api/secrets/[id]/route.ts:44:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 30))) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
./app/api/secrets/recovery-blocks/[runId]/route.ts:4:import { authenticateSecretRoute, checkSecretRateLimit } from '@/lib/auth/secret-auth'
./app/api/secrets/recovery-blocks/[runId]/route.ts:30:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 120))) {
./app/api/secrets/recovery-blocks/[runId]/route.ts:48:    if (!(await checkSecretRateLimit(auth.ctx.clientIp, 180))) {
./app/api/sheet-store/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/alerts/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/addresses/check-batch/route.ts:9:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/addresses/bulk/route.ts:4:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/addresses/bulk-delete/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/addresses/route.ts:7:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/recover/history/route.ts:4:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/cron/alerts/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/ai/route.ts:4:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/portfolio/snapshots/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
./app/api/settings/route.ts:3:import { authenticateSecretRoute } from '@/lib/auth/secret-auth'
EXIT:0
```

### AFTER search (`checkSecretRateLimit|createRateLimitRejectionResponse|secret-auth|rate_limits`)
All 7 callers (`vanity/plans`, `secrets`, `secrets/bulk`, `secrets/batch`, `secrets/[id]`, `secrets/recovery-templates/[runId]`, `secrets/recovery-blocks/[runId]`) import and call both `checkSecretRateLimit` and `createRateLimitRejectionResponse`. `EXIT_GREP:0`.

### Tests
```text
$ bun scripts/test-secret-rate-limit.ts
unit ok/boundary/limited: r1=allowed, r2=allowed, r3=limited
unit failures: connect=unavailable, update=unavailable, nullDoc=unavailable
helper responses: 429/503 envelopes and headers verified
POST /api/secrets (limit=60): dbFail=503, atLimit=400, overLimit=429
POST /api/secrets/bulk (limit=120): dbFail=503, atLimit=400, overLimit=429
POST /api/secrets/batch (limit=120): dbFail=503, atLimit=400, overLimit=429
GET /api/secrets/[id] (limit=60): dbFail=503, atLimit=500, overLimit=429
PATCH /api/secrets/[id] (limit=30): dbFail=503, atLimit=400, overLimit=429
GET /api/secrets/recovery-templates/[runId] (limit=60): dbFail=503, atLimit=500, overLimit=429
PUT /api/secrets/recovery-templates/[runId] (limit=60): dbFail=503, atLimit=400, overLimit=429
GET /api/secrets/recovery-blocks/[runId] (limit=120): dbFail=503, atLimit=500, overLimit=429
POST /api/secrets/recovery-blocks/[runId] (limit=180): dbFail=503, atLimit=400, overLimit=429
POST /api/vanity/plans (limit=60): dbFail=503, atLimit=400, overLimit=429
ALL SECRET RATE LIMIT TESTS PASSED
EXIT_RL:0

$ bun scripts/test-fail-closed-auth.ts
ALL FAIL-CLOSED AUTH CHECKS PASSED
EXIT_FC:0

$ bun scripts/test-recovery-templates-auth.ts
503 unset SITE_PASSCODE: GET=503, PUT=503, DELETE=503
401 fake Bearer: GET=401, PUT=401, POST=401, DELETE=401
validation: csrf=403, badId=503, badGran=503, badTpl=503
SKIPPED live MongoDB 400/200 checks: MONGODB_URI is not set (fail-closed rate limiter returned 503)
AUTH & FAIL-CLOSED RATE LIMIT CHECKS PASSED
EXIT_TPL:0

$ bun scripts/test-recovery-blocks-claim.ts
503 unset SITE_PASSCODE: GET=503, POST=503, DELETE=503
401 fake Bearer: GET=401, POST=401
validation: csrf=403, badId=503, badAction=503, badTotal=503
PASS concurrent claim: client-A=[0,2,4,6,8], client-B=[1,3,5,7,9], duplicates=0
PASS release/reclaim/mark-done: counts={"free":0,"claimed":9,"done":1,"totalAllocated":10}
NOTE: live MongoDB 200 round-trip skipped (MONGODB_URI unset in this sandbox)
ALL RECOVERY BLOCKS TESTS PASSED
EXIT_BLK:0
```

### Typecheck, Lint, Build, Dev Server & Live Checks
```text
$ bun run typecheck
$ tsc --noEmit
EXIT_TYPECHECK:0

$ lint_applet
Linting completed successfully
$ NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts

$ compile_applet
Build succeeded - the applet is compiled

$ rm -rf .next
CLEANED_NEXT:0

$ restart_dev_server
Dev server restarted successfully

--- /api/version ---
{"version":"0.1.32","sha":"dev","buildId":"0.1.32-dev-20261224T071947Z","buildTime":"2026-12-24T07:19:47.207Z"}
HTTP:200
--- /api/health ---
{"ok":true,"status":"ok","timestamp":"2026-12-24T07:20:05.743Z"}
HTTP:200
--- /login ---
HTTP:200
--- /recover/partial-key ---
HTTP:302
--- /this-does-not-exist ---
HTTP:302
```

### `git diff --stat`
Not available: `/app/applet` is not initialized as a git repository (`git diff --stat` exits `129`). Changed files and SHA-256 checksums are listed above.

## Problems
- None unresolved in code. During verification, two initial catches were fixed in-turn:
  1. `scripts/test-secret-rate-limit.ts` initially imported `bun:test` statically (failing `tsc --noEmit` because `@types/bun` is not installed); switched to a type-guarded runtime dynamic import and verified `EXIT_TYPECHECK:0`.
  2. `scripts/test-recovery-templates-auth.ts` and `scripts/test-recovery-blocks-claim.ts` previously expected `400` validation errors even when `MONGODB_URI` was unset because the rate limiter failed open; updated to assert `503` when `MONGODB_URI` is unset and `400` when configured.

## Noticed
1. `app/api/secrets/[id]/route.ts` `DELETE` and `app/api/secrets/recovery-templates/[runId]/route.ts` `DELETE` and `app/api/secrets/recovery-blocks/[runId]/route.ts` `DELETE` do not call `checkSecretRateLimit()` (unchanged per prompt scope).
2. `getRateLimitsCollection()` in `lib/db/mongo.ts` swallows index creation errors inside `catch {}`; if index creation fails due to permissions while writes still succeed, uniqueness relies on existing indexes.
3. Live MongoDB `200` round-trips for `recovery_templates` and `recovery_blocks` remain skipped locally because `MONGODB_URI` is unset in this sandbox.

## Next step
- Run `bun scripts/test-recovery-templates-auth.ts` and `bun scripts/test-recovery-blocks-claim.ts` in an environment with `MONGODB_URI` and `MONGODB_DB` configured to verify live MongoDB `400`/`200` paths and real rate-limit TTL expiration.
