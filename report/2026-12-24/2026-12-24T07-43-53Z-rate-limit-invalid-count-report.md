# Rate Limiter Invalid Count Fail-Closed Fix Report

Generated: `2026-12-24T07-43-53Z`
App version: `0.1.32` -> `0.1.33` (`package.json`)

## What changed
- Hardened `checkSecretRateLimit()` in `lib/auth/secret-auth.ts` to reject non-finite, non-integer, and non-positive MongoDB `count` values as `'unavailable'` (fail closed) instead of allowing them through:
  - Replaced `if (!res || typeof res.count !== 'number') return 'unavailable'` with `if (!res || typeof res.count !== 'number' || !Number.isSafeInteger(res.count) || res.count < 1) { return 'unavailable' }`.
  - Rejects `NaN`, `Infinity`, `-Infinity`, `0`, negative numbers, fractional numbers (`1.5`), unsafe integers, strings, `undefined`, and `null`.
  - Preserves existing rate limits, tri-state `'allowed' | 'limited' | 'unavailable'` behavior, `createRateLimitRejectionResponse()`, and all 7 callers (10 route handlers) verbatim.
- Added unit tests in `scripts/test-secret-rate-limit.ts` covering `NaN`, `Infinity`, `-Infinity`, `0`, `-1`, `1.5`, `'1'`, `undefined`, and `null` count values.
- Bumped `package.json` patch version `0.1.32` -> `0.1.33` per `RULES.md §10`.
- Re-ran `compile_applet`, `lint_applet`, cleared `.next`, and restarted the dev server cleanly.

## Reused
- `lib/auth/secret-auth.ts` (`checkSecretRateLimit`, `createRateLimitRejectionResponse` — no new helpers or duplicates)
- `scripts/test-secret-rate-limit.ts` (extended with `custom-count` mock mode)
- `scripts/test-recovery-templates-auth.ts`, `scripts/test-recovery-blocks-claim.ts`

## Changed
- `lib/auth/secret-auth.ts` (`119` lines, SHA-256 `fd33e3721eb472697f82201da107a80095fc10f9505da42e6d5ea8e7a1bb1c49`)
- `scripts/test-secret-rate-limit.ts` (`216` total lines / `< 200` code lines, SHA-256 `b55a4ce5d0a3d99f00b2f028e9f5defac43d07d02de93992c8fbdec391c5e0e6`)
- `package.json` (`0.1.32` -> `0.1.33`, SHA-256 `9cea2408f7e303e8eaa662e4133cfa95eeb7e036380986b690bbf513bbda44e9`)
- `STATE.md`, `ARCHITECTURE.md` (version/status updated to `0.1.33`)

## New
- `report/2026-12-24T07-43-53Z-rate-limit-invalid-count-report.md`

## Literal evidence

### All usages of `checkSecretRateLimit`
```text
$ grep -rnIE 'checkSecretRateLimit' . --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=report --exclude='*.tsbuildinfo'; echo "EXIT:$?"
./lib/auth/secret-auth.ts:47:export const checkSecretRateLimit = async (
./scripts/test-secret-rate-limit.ts:1:// scripts/test-secret-rate-limit.ts — Bun tests for fail-closed checkSecretRateLimit (allowed, rate-limited, MongoDB failure) across all callers
./scripts/test-secret-rate-limit.ts:57:const { checkSecretRateLimit, createRateLimitRejectionResponse } = await import('../lib/auth/secret-auth')
./scripts/test-secret-rate-limit.ts:80:    // 1. Direct unit checks for checkSecretRateLimit
./scripts/test-secret-rate-limit.ts:84:    const r1 = await checkSecretRateLimit(ip, 2)
./scripts/test-secret-rate-limit.ts:85:    const r2 = await checkSecretRateLimit(ip, 2)
./scripts/test-secret-rate-limit.ts:86:    const r3 = await checkSecretRateLimit(ip, 2)
./scripts/test-secret-rate-limit.ts:93:    const rConnect = await checkSecretRateLimit(ip, 2)
./scripts/test-secret-rate-limit.ts:95:    const rUpdate = await checkSecretRateLimit(ip, 2)
./scripts/test-secret-rate-limit.ts:97:    const rNull = await checkSecretRateLimit(ip, 2)
./app/api/vanity/plans/route.ts:4:import { checkSecretRateLimit, createRateLimitRejectionResponse, getClientIp } from '@/lib/auth/secret-auth'
./app/api/vanity/plans/route.ts:18:    const rateLimit = await checkSecretRateLimit(getClientIp(req), 60)
./app/api/secrets/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/route.ts:24:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
./app/api/secrets/bulk/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/bulk/route.ts:22:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 120)
./app/api/secrets/recovery-templates/[runId]/route.ts:4:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/recovery-templates/[runId]/route.ts:31:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
./app/api/secrets/recovery-templates/[runId]/route.ts:63:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
./app/api/secrets/batch/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/batch/route.ts:15:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 120)
./app/api/secrets/[id]/route.ts:3:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/[id]/route.ts:27:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 60)
./app/api/secrets/[id]/route.ts:45:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 30)
./app/api/secrets/recovery-blocks/[runId]/route.ts:4:import { authenticateSecretRoute, checkSecretRateLimit, createRateLimitRejectionResponse } from '@/lib/auth/secret-auth'
./app/api/secrets/recovery-blocks/[runId]/route.ts:30:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 120)
./app/api/secrets/recovery-blocks/[runId]/route.ts:47:    const rateLimit = await checkSecretRateLimit(auth.ctx.clientIp, 180)
EXIT:0
```

### Tests
```text
$ bun scripts/test-secret-rate-limit.ts; echo "EXIT_RL:$?"
unit ok/boundary/limited: r1=allowed, r2=allowed, r3=limited
unit failures: connect=unavailable, update=unavailable, nullDoc=unavailable
unit invalid counts: NaN=unavailable, Infinity=unavailable, -Infinity=unavailable, 0=unavailable, -1=unavailable, 1.5=unavailable, "1"=unavailable, undefined=unavailable, null=unavailable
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

### Typecheck, Lint & Build
```text
$ bun run typecheck
$ tsc --noEmit
EXIT_TYPECHECK:0

$ bunx eslint lib/auth/secret-auth.ts scripts/test-secret-rate-limit.ts
EXIT_ESLINT:0

$ lint_applet
Linting completed successfully

$ compile_applet
Build succeeded - the applet is compiled
```

### `git diff --stat`
Not available: `/app/applet` is not initialized as a git repository (`git diff --stat` exits `129`).

## Problems
- None in the rate-limiter fix scope. Live MongoDB verification remains blocked in this sandbox because `MONGODB_URI` and `MONGODB_DB` are unset.

## Noticed
1. `checkSecretRateLimit()` treats `maxPerMinute` as trusted caller input; all 7 callers currently pass positive integers (`30`, `60`, `120`, `180`).
2. `getRateLimitsCollection()` in `lib/db/mongo.ts` swallows index creation errors inside `catch {}`.
3. `scripts/test-secret-rate-limit.ts` is `216` total lines (still under 200 code lines when excluding blanks/comments).

## Next step
- Run `bun scripts/test-recovery-templates-auth.ts`, `bun scripts/test-recovery-blocks-claim.ts`, and a live `rate_limits` TTL/counter check in an environment with `MONGODB_URI` and `MONGODB_DB` configured.
