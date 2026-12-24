# Live MongoDB Fail-Closed Rate Limiter Verification Report

Generated: `2026-12-24T07-38-54Z`
App version: `0.1.32` (`package.json`, unchanged — no app/UI/config files modified)

## What changed
- Verification-only run against the current environment; **no application code or configuration files were edited**.
- Checked boolean presence only (never read, printed, or requested values) of required server env vars:
  - `MONGODB_URI`: `false` (unset)
  - `MONGODB_DB`: `false` (unset)
  - `SITE_PASSCODE`: `false` (unset)
  - Local `.env*` files present: `.env.example` only
  - Local MongoDB binary / listener: `NO_MONGO_BIN`, `NO_PORT_27017`
- Executed all three requested test suites:
  - `bun scripts/test-secret-rate-limit.ts` -> **PASS (mocked MongoDB)** (`EXIT_RL:0`)
  - `bun scripts/test-recovery-templates-auth.ts` -> **PARTIAL PASS (auth/CSRF/fail-closed `503` verified; live MongoDB `400`/`200` skipped)** (`EXIT_TPL:0`)
  - `bun scripts/test-recovery-blocks-claim.ts` -> **PARTIAL PASS (auth/CSRF/fail-closed `503` + mocked atomic claim verified; live MongoDB `400`/`200` skipped)** (`EXIT_BLK:0`)
- **Live MongoDB verification was NOT performed** because `MONGODB_URI` and `MONGODB_DB` are unset and no MongoDB instance is available in this sandbox.

## Exact skipped live MongoDB checks
1. **Real MongoDB `allowed` / boundary / `limited` (`429`)** counter increments and `idx_rate_limits_key_unique` upsert behavior on `rate_limits` across all 10 handlers (`POST /api/secrets`, `POST /api/secrets/bulk`, `POST /api/secrets/batch`, `GET/PATCH /api/secrets/[id]`, `GET/PUT/POST /api/secrets/recovery-templates/[runId]`, `GET/POST /api/secrets/recovery-blocks/[runId]`, `POST /api/vanity/plans`).
2. **Real MongoDB `unavailable` (`503`)** during live connection loss / topology failure / auth failure (currently covered only by mocked throws and unset `MONGODB_URI` in this sandbox).
3. **Real MongoDB TTL expiration** for `rate_limits` documents via `idx_rate_limits_expiresAt_ttl` (`expiresAt`, `expireAfterSeconds: 0`, 120s window set on `$setOnInsert`).
4. **Live `recovery_templates` `400` validation & `200` save/read/list-exclusion/delete round-trip** in `scripts/test-recovery-templates-auth.ts`.
5. **Live `recovery_blocks` `400` validation, concurrent multi-client `200` claim, release, reclaim, mark-done, counts, and delete round-trip** in `scripts/test-recovery-blocks-claim.ts`.

## Reused
- `scripts/test-secret-rate-limit.ts`
- `scripts/test-recovery-templates-auth.ts`
- `scripts/test-recovery-blocks-claim.ts`
- `lib/auth/secret-auth.ts` (read/verified; unchanged)
- `lib/db/mongo.ts` (read/verified; unchanged)

## Changed
- `STATE.md` (updated timestamp and latest verification note; no code changes)

## New
- `report/2026-12-24T07-38-54Z-live-mongo-rate-limit-verification-report.md`

## Literal evidence

### Environment presence check (booleans only; no values printed)
```text
$ bun -e "console.log({ MONGODB_URI: Boolean(process.env.MONGODB_URI?.trim()), MONGODB_DB: Boolean(process.env.MONGODB_DB?.trim()), SITE_PASSCODE: Boolean(process.env.SITE_PASSCODE?.trim()) })"; ls -la .env* 2>/dev/null; echo "EXIT:$?"
{
  MONGODB_URI: false,
  MONGODB_DB: false,
  SITE_PASSCODE: false,
}
-rw-r--r-- 1 root root 1666 Dec 24 06:47 .env.example
EXIT:0

$ which mongod mongosh 2>/dev/null || echo "NO_MONGO_BIN"; ss -tlnp 2>/dev/null | grep 27017 || echo "NO_PORT_27017"
NO_MONGO_BIN
NO_PORT_27017
```

### Requested test runs
```text
$ bun scripts/test-secret-rate-limit.ts; echo "EXIT_RL:$?"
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

$ bun scripts/test-recovery-templates-auth.ts; echo "EXIT_TPL:$?"
503 unset SITE_PASSCODE: GET=503, PUT=503, DELETE=503
401 fake Bearer: GET=401, PUT=401, POST=401, DELETE=401
validation: csrf=403, badId=503, badGran=503, badTpl=503
SKIPPED live MongoDB 400/200 checks: MONGODB_URI is not set (fail-closed rate limiter returned 503)
AUTH & FAIL-CLOSED RATE LIMIT CHECKS PASSED
EXIT_TPL:0

$ bun scripts/test-recovery-blocks-claim.ts; echo "EXIT_BLK:$?"
503 unset SITE_PASSCODE: GET=503, POST=503, DELETE=503
401 fake Bearer: GET=401, POST=401
validation: csrf=403, badId=503, badAction=503, badTotal=503
PASS concurrent claim: client-A=[0,2,4,6,8], client-B=[1,3,5,7,9], duplicates=0
PASS release/reclaim/mark-done: counts={"free":0,"claimed":9,"done":1,"totalAllocated":10}
NOTE: live MongoDB 200 round-trip skipped (MONGODB_URI unset in this sandbox)
ALL RECOVERY BLOCKS TESTS PASSED
EXIT_BLK:0
```

### Typecheck / lint / build
Not rerun because no source files were edited in this run (most recent verified results at `v0.1.32` are in `report/2026-12-24T07-20-29Z-fail-closed-rate-limiter-report.md`: `EXIT_TYPECHECK:0`, `lint_applet` pass, `compile_applet` success).

### `git diff --stat`
Not available: `/app/applet` is not initialized as a git repository (`git diff --stat` exits `129`).

## Problems
- **Blocker for live verification**: `MONGODB_URI` and `MONGODB_DB` are unset and no local MongoDB server is installed/running in this sandbox, so real database counter, outage, TTL-expiration, and `400`/`200` round-trip checks could not be executed.

## Noticed
1. `lib/auth/secret-auth.ts` checks `typeof res.count !== 'number'` rather than `typeof res.count !== 'number' || !Number.isFinite(res.count)` (a hypothetical `NaN` count would evaluate `NaN > maxPerMinute` as `false` and return `'allowed'`).
2. `getRateLimitsCollection()` in `lib/db/mongo.ts` swallows index creation errors inside `catch {}`, so a failed `idx_rate_limits_expiresAt_ttl` creation on a fresh DB would go unnoticed.
3. MongoDB's TTL background monitor runs approximately every 60 seconds, so actual document removal for `expiresAt = now + 120000` will occur roughly 120–180 seconds after window creation when tested live.

## Next step
- Re-run this verification in a staging/configured environment where `MONGODB_URI` and `MONGODB_DB` are set (e.g., execute `bun scripts/test-recovery-templates-auth.ts`, `bun scripts/test-recovery-blocks-claim.ts`, and a targeted live `rate_limits` allowed/limited/TTL check against a disposable test IP key).
