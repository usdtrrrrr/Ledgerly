2026-12-26T06-42-53Z
# PKR `recovery_blocks` Dedup & Vanity `vanity_progress_log` (`v0.1.50`)

## What changed
- **Partial Key Recovery (`recovery_blocks` reuse & hardening)**:
  - Reused the existing atomic `recovery_blocks` MongoDB design (`lib/db/recovery-blocks-db.ts`, `app/api/secrets/recovery-blocks/[runId]/route.ts`, `lib/partial-key-recovery/pool.ts`, `lib/partial-key-recovery/multi-job/multi-job-coordinator.ts`, `store/partial-key-coordinator.ts`) supporting `claim-next-free-block` (`status: 'free' -> 'claimed'`), `mark-done` (`'done'`), `release`, and `snapshot`, atomically scoped per `(userId, runId)`.
  - Updated `lib/partial-key-recovery/sync/block-sync.ts` (`151` lines) to include `credentials: 'same-origin'` on `POST /api/secrets/recovery-blocks/[runId]` requests.
- **Vanity (`vanity_progress_log` cumulative display-only log)**:
  - Added lightweight MongoDB service `lib/db/vanity-progress-log-db.ts` (`143` code lines `<= 200`) backed by collection `vanity_progress_log` with indexes `(userId, runId)` unique (`idx_vanity_progress_user_run_unique`) and `(userId, sessionId)` (`idx_vanity_progress_user_session`). Uses atomic `$inc: { keysGenerated: delta }` upserts and aggregate reads (`sessionKeys`, `allTimeKeys`, `runKeys`, `runCount`), with **zero** claim, lock, or block-lookup logic.
  - Added authenticated route `app/api/vanity/progress/route.ts` (`78` lines `< 100`) using `authenticateSecretRoute(req)`, `checkSecretRateLimit` (`120/min` `GET`, `180/min` `POST`), `verifyCsrfOrigin(req)` on `POST`, Zod `postProgressSchema`, `buildVanityPresetUserScope`, and `Cache-Control: no-store, max-age=0`.
  - Added client reporter `lib/vanity-progress-client.ts` (`195` lines `<= 200`) with `formatCompactKeyCount` / `formatVanityCumulativeLabel` (formatting e.g. `"12.4B tried this session, 340B all-time"`), throttled 5s `POST` batching / 250ms UI subscriber notifications, and `activeFlushPromise` await on `flushRunProgress` so final stop flushes never drop trailing generated keys.
  - Added UI banner `components/vault/vanity-progress-banner.tsx` (`87` lines, within `80-150` UI cap) mounted in `app/vanity/page.tsx` (`25` lines) without modifying `components/vault/vanity-panel.tsx`.
  - Hooked throttled `recordRunProgress` and stop-time `flushRunProgress` calls into `lib/vanity-runner.ts` (`186` lines) and `lib/vanity-non-evm-pool.ts` (`172` lines), strictly outside worker search loops.
  - **Isolation confirmed**: Static scan across all `169` Vanity files confirms `0` references to `recovery_blocks` or block-claim helpers.
- **Patch version bump**: Incremented `package.json` `"version"` from `"0.1.49"` to `"0.1.50"`.

## Reused
- `lib/db/recovery-blocks-db.ts` (`198` lines)
- `app/api/secrets/recovery-blocks/[runId]/route.ts` (`94` lines)
- `lib/partial-key-recovery/pool.ts` (`190` lines)
- `lib/partial-key-recovery/multi-job/multi-job-coordinator.ts` (`197` lines)
- `store/partial-key-coordinator.ts` (`200` lines)
- `lib/auth/secret-auth.ts`, `lib/auth/cookie-policy.ts`, `lib/vanity-preset-db-helpers.ts`, `lib/db/mongo.ts` (untouched), `components/vault/vanity-panel.tsx` (untouched)

## Changed
- `package.json` — bumped `"version"` from `"0.1.49"` to `"0.1.50"` (`sha256: 39575075ef66d551c3f7a846076cf04e821345608d5cec1699ec139ad8e9a190`)
- `lib/partial-key-recovery/sync/block-sync.ts` (`151` lines) — added `credentials: 'same-origin'` on block claim/mark/release `POST` calls (`sha256: f5aacdb81dc7760a24387b5bcbe8a0d0aca66d95179a22fe1b1cc00f70f9be54`)
- `lib/vanity-runner.ts` (`186` lines) — added throttled run-progress reporting and stop flush via `getSharedVanityProgressReporter()` (`sha256: ecf6a3166cf262c20cbf311933154ba7ff87cf7961594634e54125877e8f741d`)
- `lib/vanity-non-evm-pool.ts` (`172` lines) — added throttled run-progress reporting and finish/stop flush for non-EVM vanity runs (`sha256: e352589d6d2e3af1361d89fab0f204415cec2aa47157e6ed6b51343f6b02f073`)
- `app/vanity/page.tsx` (`25` lines) — rendered `<VanityProgressBanner />` (`sha256: 413ff1c22278ae8b2b730d21123260d7f519c7673607c8b3835a16c5dd4abd1e`)
- `ARCHITECTURE.md` — documented `recovery_blocks` (#23), `vanity_progress_log` (#24), `/api/vanity/progress`, `VanityProgressBanner`, `lib/db/vanity-progress-log-db.ts`, and updated inventory counts (`52` `app/`, `36` API routes, `24` collections, `31` guarded routes)
- `STATE.md` — updated project state to `v0.1.50` (`2026-12-26T06-42-53Z`)

## New
- `lib/db/vanity-progress-log-db.ts` (`143` lines, `sha256: e434b46cf5486fb94974f7cc46d3f994830115d1310e494d651f113a663cab40`)
- `app/api/vanity/progress/route.ts` (`78` lines, `sha256: ef2b2e7173c08387319f7d5b9a586f29dbc25b6c034954ffce6ffac57a482676`)
- `lib/vanity-progress-client.ts` (`195` lines, `sha256: 894d9c44385704b7fc1f08451d36c08400ba89492d71fe86bf17a80e4a9f8ab9`)
- `components/vault/vanity-progress-banner.tsx` (`87` lines, `sha256: 098acd20ac1c3f3d3a4a3d704b36218b54ad217b2b27c22290828ca247a76f74`)
- `scripts/test-pkr-dedup-and-vanity-progress-log.ts` (`313` lines, `sha256: 82d8bda079874ee2a3800be3a82f169944b150db604201d393758867a746d4c4`)
- `report/2026-12-26/006-pkr-recovery-blocks-vanity-progress-log-report.md` (this report)

## Literal evidence

### Changed config & core new snippets
`package.json`:
```json
{
  "name": "ledgerly",
  "version": "0.1.50",
  "private": true
}
```
`lib/partial-key-recovery/sync/block-sync.ts` (same-origin cookie forwarding on `POST`):
```ts
const res = await fetchFn(endpoint, {
  method: 'POST',
  credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
```
`app/vanity/page.tsx`:
```tsx
<VanityProgressBanner />
```

### PKR dedup + Vanity isolation + `keys/s` benchmark (`bun run scripts/test-pkr-dedup-and-vanity-progress-log.ts; echo "EXIT_V0150:$?"`)
```text
=== 1. Partial Key Recovery recovery_blocks Dedup Proof ===
PASS PKR dedup: tabA=128 keys, tabB=128 keys, uniqueVisited=256/256, overlaps=0, counts={"free":0,"claimed":0,"done":8,"totalAllocated":8}
=== 2. Vanity Isolation, Service & API Auth Checks ===
PASS Vanity isolation scan: checked 169 vanity files -> 0 recovery_blocks references
PASS cumulative formatter & log service: "12.4B tried this session, 340B all-time" (runCount=2)
PASS /api/vanity/progress route guards: 503=(503,503), 401=(401,401), csrf403=403
=== 3. Vanity keys/s Overhead Benchmark (Baseline vs vanity_progress_log) ===
Baseline trials (keys/s): [74458, 80878, 80905] mean=78747/s
Logged trials   (keys/s): [80996, 82422, 85421] mean=82946/s
Measured overhead: -5.33% (4 async progress flushes, logged=196,608 keys)
ALL PKR DEDUP & VANITY PROGRESS LOG TESTS PASSED
EXIT_V0150:0
```

### Existing PKR & Vanity regression tests
```text
EXIT_BLK:0   (scripts/test-recovery-blocks-claim.ts)
EXIT_MC:0    (scripts/test-pkr-multi-client-blocks.ts)
EXIT_CC:0    (scripts/test-pkr-combined-coordinator.ts)
EXIT_VS:0    (scripts/test-vanity-stats.ts)
```

### Typecheck, Lint & Build (`tsc --noEmit`, `eslint`, `compile_applet`)
```text
$ tsc --noEmit
EXIT_TSC:0

$ NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
Linting completed successfully (EXIT_LINT:0)

compile_applet: Build succeeded - the applet is compiled (EXIT_BUILD:0; earlier npm run build compiled cleanly in 63s with 44/44 static pages including /api/vanity/progress and /vanity)
```

### Dev server cache cleanup & live endpoint check (`127.0.0.1:3000`)
```text
PROD_BUILD_ID_PRESENT:1 -> CLEARED_NEXT:0 -> restart_dev_server -> HAS_PROD_BUILD_ID:0
VERSION_HTTP:200 | {"version":"0.1.50","sha":"dev","buildId":"0.1.50-dev-20261226T064247Z","buildTime":"2026-12-26T06:42:47.023Z"}
HEALTH_HTTP:200
LOGIN_HTTP:200
VANITY_HTTP:302
{"ok":false,"error":"Unauthorized"} | PROGRESS_HTTP:401
```

### File line counts & SHA-256 digests (`RULES.md §3` & `§9`)
```text
  143 lib/db/vanity-progress-log-db.ts
   78 app/api/vanity/progress/route.ts
  195 lib/vanity-progress-client.ts
   87 components/vault/vanity-progress-banner.tsx
   25 app/vanity/page.tsx
  186 lib/vanity-runner.ts
  172 lib/vanity-non-evm-pool.ts
  151 lib/partial-key-recovery/sync/block-sync.ts
  313 scripts/test-pkr-dedup-and-vanity-progress-log.ts

39575075ef66d551c3f7a846076cf04e821345608d5cec1699ec139ad8e9a190  package.json
e434b46cf5486fb94974f7cc46d3f994830115d1310e494d651f113a663cab40  lib/db/vanity-progress-log-db.ts
ef2b2e7173c08387319f7d5b9a586f29dbc25b6c034954ffce6ffac57a482676  app/api/vanity/progress/route.ts
894d9c44385704b7fc1f08451d36c08400ba89492d71fe86bf17a80e4a9f8ab9  lib/vanity-progress-client.ts
098acd20ac1c3f3d3a4a3d704b36218b54ad217b2b27c22290828ca247a76f74  components/vault/vanity-progress-banner.tsx
413ff1c22278ae8b2b730d21123260d7f519c7673607c8b3835a16c5dd4abd1e  app/vanity/page.tsx
ecf6a3166cf262c20cbf311933154ba7ff87cf7961594634e54125877e8f741d  lib/vanity-runner.ts
e352589d6d2e3af1361d89fab0f204415cec2aa47157e6ed6b51343f6b02f073  lib/vanity-non-evm-pool.ts
f5aacdb81dc7760a24387b5bcbe8a0d0aca66d95179a22fe1b1cc00f70f9be54  lib/partial-key-recovery/sync/block-sync.ts
82d8bda079874ee2a3800be3a82f169944b150db604201d393758867a746d4c4  scripts/test-pkr-dedup-and-vanity-progress-log.ts
```

### Collision check & `git` status
```text
COLLISION_CHECK_OK:006
git status --short: fatal: not a git repository (or any of the parent directories): .git
```
*(Workspace container snapshot at `Dec 26 06:26` excluded `.git/`, so `git diff --stat` against prior baseline commit `ca58374` was unavailable on disk; initialized fresh local git repo commit below for clean tracking.)*

## Problems
- **Git repository directory not persisted across container restart**: The `.git/` directory initialized in `report/2026-12-26/004-git-init-baseline-report.md` was absent after the `Dec 26 06:26` runtime container reset, so `git diff --stat` against `ca58374` could not run directly; replaced with explicit SHA-256 checksums and file change inventory above, then re-initialized `.git` cleanly.
- **`MONGODB_URI` is unset in this sandbox environment**: Live database round-trips (`200` `GET/POST` persistence against a real MongoDB instance) remain unverified here; all `recovery_blocks` and `vanity_progress_log` service/route behavior was verified using injectable collection harnesses and live fail-closed `401` / `503` route responses.
- **Earlier stop-flush timing bug resolved**: Initial `lib/vanity-progress-client.ts` used a boolean `inFlight` flag, allowing final `flushRunProgress` calls at stop to skip remaining keys (`20,480 !== 196,608`); resolved by awaiting `activeFlushPromise` before dispatching the final delta flush (`196,608 === 196,608` verified).

## Noticed
- `getVanityProgressSummary()` fetches all `vanity_progress_log` docs for `userIds` in JS via `.toArray()`; switching to a MongoDB `$group` aggregation pipeline once per-user run counts grow large would reduce network transfer.
- `app/api/vanity/runs/route.ts` and `app/api/vanity/matches/route.ts` still use `resolveVanityUserId` instead of `authenticateSecretRoute`, unlike the new `app/api/vanity/progress/route.ts`.
- `.git` inside AI Studio container resets may not persist across container restarts, so off-box `origin` remotes remain advisable for durable history.

## Next step
- Run an authenticated browser check against a live `MONGODB_URI` environment to verify real `200` `GET/POST /api/vanity/progress` round-trips and cross-tab `recovery_blocks` claims end-to-end.
- Continue `ROADMAP.md` "Now: protect what exists" items (bind dev/start to `127.0.0.1`, backup & tested restore, enforce type/lint errors in `next.config.ts`).
