# Recovery Templates Secret Route & MongoDB Collection — 2026-12-23T11-10-16Z

## What changed
- Updated `RULES.md §5` with the `2026-12-23` owner decision allowing Partial Key Recovery templates to sync to MongoDB collection `recovery_templates` scoped by `userId`.
- Added `lib/db/recovery-templates-db.ts` (95 lines) managing `recovery_templates` with unique `(userId, runId)` index.
- Added authenticated, rate-limited, CSRF-checked `app/api/secrets/recovery-templates/[runId]/route.ts` (96 lines `< 100`) supporting `PUT`/`POST` save, single-record `GET` by `runId`, and `DELETE`, never returning templates in list responses, URL queries, or logs.
- Updated `app/api/recover/history/route.ts` so `DELETE` cascades deletion to `recovery_templates` and `POST` skips stale checkpoints with older `updatedAt`.

## Reused
- `lib/auth/secret-auth.ts` (`authenticateSecretRoute`, `checkSecretRateLimit`)
- `lib/auth/cookie-policy.ts` (`verifyCsrfOrigin`)
- `app/api/secrets/[id]/route.ts` (route pattern)
- `lib/db/mongo.ts` (`getMongoDb`)
- `lib/partial-key-recovery/key-template.ts` (`parseKeyTemplate`, `computeTemplateSignature`)

## Changed
- `RULES.md` (§5 updated for owner decision)
- `app/api/recover/history/route.ts` (212 lines)

## New
- `lib/db/recovery-templates-db.ts` (95 lines)
- `app/api/secrets/recovery-templates/[runId]/route.ts` (96 lines)
- `scripts/test-recovery-templates-auth.ts`
- `report/2026-12-23T11-10-16Z-recovery-templates-secret-route-report.md`

## Literal evidence
### `npx tsx scripts/test-recovery-templates-auth.ts; echo "EXIT_TPL:$?"`
```
503 unset SITE_PASSCODE: GET=503, PUT=503, DELETE=503
401 fake Bearer: GET=401, PUT=401, POST=401, DELETE=401
validation: csrf=403, badId=400, badGran=400, badTpl=400
SKIPPED live MongoDB 200 round-trip: MONGODB_URI is not set in this environment
AUTH & VALIDATION CHECKS PASSED
EXIT_TPL:0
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
8be512c8f977f3f8605d108ed19991ad002618623049f94cd22ea9bba3053b56  app/api/secrets/recovery-templates/[runId]/route.ts
924e00d46c97d6e43b8768e4d23734b5d972e0cec8104922ac2b4d74a1f6cf66  lib/db/recovery-templates-db.ts
27bbf043fbae4847ee2edd3536a27474453b90059f6a4b1305d164ea13dbe42a  app/api/recover/history/route.ts
```

## Problems
- `MONGODB_URI` is unset in this container environment, so live MongoDB `200` save/read/delete round-trip was skipped (`503`, `401`, `403`, `400` and header/body route checks ran live).
- `app/api/recover/history/route.ts` remains 212 lines (`RULES.md §3` pre-existing violation).
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- `GET` and `POST`/`PUT` share the 60 req/min IP rate limit via `checkSecretRateLimit()`, which fails open when MongoDB is unreachable.

## Next step
- Run `npx tsx scripts/test-recovery-templates-auth.ts` in an environment with `MONGODB_URI` and `MONGODB_DB` configured to record a live `200` save/read/delete round-trip.
