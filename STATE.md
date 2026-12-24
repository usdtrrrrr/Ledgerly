# Ledgerly — Project State

Last updated: `2026-12-24T04-23-59Z` (`v0.1.29`).

## What Exists
- **App**: Ledgerly `v0.1.29` (`package.json`), Next.js 15 (`15.5.29`) App Router, React 19, TypeScript 5.9, Tailwind CSS v4, Zustand, Zod, MongoDB (**22 collections**; 16 indexed, 6 unindexed), optional Google Sheets Apps Script proxy (16 actions).
- **Scale**: 49 files in `app/` (12 pages, **34** API `route.ts` endpoints: 29 handler-guarded + 5 intentionally public/auth-bootstrap, `layout.tsx`, `not-found.tsx`, `globals.css`), 262 files in `components/` (`layout`: 6, `markets`: 14, `ui`: 6, `vault`: 236), 321 files in `lib/` (`lib/partial-key-recovery`: 34, `lib/db`: 9, 16 subfolders total), 9 files in `hooks/`, 3 files in `store/`, 4 files in `types/`, 113 files in `scripts/`, 77 files in `report/` (all matching `YYYY-MM-DDTHH-MM-SSZ-*-report.md`), 1 doc (`docs/SETUP.md`), 10 static assets in `public/`, 20 seeded blockchain RPC chains, 2 IndexedDB databases.
- **Environment variable names referenced in code** (23 total; values never read/printed): `API_URL` *(offline script only)*, `APP_URL`, `COINGECKO_API_KEY`, `DISABLE_HMR`, `ETHERSCAN_API_KEY`, `FRED_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `LOGIN_LINK_SECRET`, `MONGODB_DB`, `MONGODB_URI`, `NEXT_BUILD_DIR`, `NEXT_OUTPUT_STANDALONE`, `NEXT_PUBLIC_APP_VERSION`, `NEXT_PUBLIC_BUILD_ID`, `NEXT_PUBLIC_BUILD_TIME`, `NEXT_PUBLIC_GIT_SHA`, `NODE_ENV`, `PREVIEW_ORIGIN`, `SHEETS_TOKEN`, `SHEETS_WEBAPP_URL`, `SITE_PASSCODE`, `VERCEL_GIT_COMMIT_SHA`.
- **Docs**: `GLOBAL-RULES.md`, `RULES.md` (§5 updated `2026-12-23` for `recovery_templates` sync), `README.md`, `docs/SETUP.md`, `ARCHITECTURE.md` (updated for `0.1.29`), `STATE.md`, `ROADMAP.md` (item 1 ticked `[x]`).

## Done (Recent Verified State)
- **Shared PKR target/pubkey/TX normalizer consolidation (`2026-12-23` / `v0.1.28`)**: Added `validateRecoveryTargetFields`, removed duplicate parsers in `batch-affine-math.ts`, `engine-selector.ts`, `worker-runner.ts`, `worker.ts`, `pool.ts`, `history-sanitize.ts`, `history-storage.ts`, `use-partial-key-recovery.ts`, and `app/api/recover/history/route.ts`; stopped invalid pubkey/TX from triggering `"Invalid address"`, and ensured worker/pool/API fail explicitly on invalid non-empty targets (`scripts/test-pkr-target-normalizer.ts` `EXIT_NORM:0`, `scripts/test-partial-key-recovery-ui.tsx` `EXIT_UI:0`).
- **MongoDB `recovery_templates` & two-client Resume sync audit (`2026-12-24T04-23-59Z`, `v0.1.29`)**: Verified `app/api/secrets/recovery-templates/[runId]/route.ts` (`96` lines `< 100`), `lib/db/recovery-templates-db.ts` (`95` lines), cascade delete in `app/api/recover/history/route.ts`, zero `"Save template on this device"` UI remnants, `template-sync.ts` (`96` lines) one-time `PKR_TEMPLATES_KEY` upload & clear, 5-minute active-elsewhere Resume block, monotonic `updatedAt` guard, and `"Not synced"` failure reporting (`scripts/test-recovery-templates-auth.ts` `EXIT_TPL:0` with live MongoDB `200` skipped due to unset `MONGODB_URI`, `scripts/test-pkr-two-client-resume.ts` `EXIT_2C:0`).
- **PKR worker sample log Web Worker parity & size compliance (`2026-12-24T04-23-59Z`, `v0.1.29`)**: Added `indexToFillIn` blank-character sampling and `MAX_MESSAGES_PER_SEC_CAP = 4` to real Web Worker `lib/partial-key-recovery/worker.ts` (`195` lines), moved `formatElapsedLabel` / `RECOVERY_SAVE_STATE_LABEL` into `sample-format.ts` (`65` lines), displayed `blankPositionsLabel` in `PartialKeyRecoveryActivityLog` header, compacted `worker-log.ts` (`193` lines `<= 200`) and `partial-key-recovery-activity-log.tsx` (`142` lines in `80–150`), and verified `EXIT_LOG:0`, `EXIT_TYPECHECK:0`, `EXIT_LINT:0`, `EXIT_BUILD:0`, and `GET /api/version` -> `0.1.29` (`HTTP:200`).
- **Fail-closed auth & API handler guards (`2026-12-22` / `2026-12-23T11-10-11Z`)**: Added `authenticateSecretRoute()` across all 29 guarded routes (`scripts/test-fail-closed-auth.ts` `EXIT_AUTH:0`).
- **PKR multi-job coordinator & stored shard resume (`2026-12-24T02-19-24Z`, `v0.1.27`)**: `multi-job-types.ts` (98 lines) and `multi-job-coordinator.ts` (190 lines) (`scripts/test-pkr-multi-job.ts` `EXIT_MJ:0`).

## Next
- Run `npx tsx scripts/test-recovery-templates-auth.ts` against a live database environment with `MONGODB_URI` & `MONGODB_DB` configured to record live `200` `recovery_templates` save/read/delete round-trips.
- Continue `ROADMAP.md` "Now: protect what exists" items (item 2 bind dev/start to `127.0.0.1`, item 3 backup & tested restore, item 5 enforce type/lint errors inside `next.config.ts`, item 6 git init; item 4 encryption at rest awaits owner decision on `RULES.md §5`).

## Known Issues & Where Code Breaks `RULES.md`
1. **`RULES.md §3` (File size caps — max 200 code lines)**:
   - **69** `.ts`/`.tsx` files exceed 200 code lines. Largest: `store/wallets.ts` (678/728), `components/vault/vault-list.tsx` (390/418), `components/vault/storage-management-panel.tsx` (354/377), `lib/vanity-draft-store.ts` (316/345), `components/ui/portal-address-menu.tsx` (294/315), `components/vault/batches-cleanup-bar.tsx` (293/316), `components/vault/use-partial-key-recovery.ts` (280/306), `lib/wallet-store-helpers.ts` (277/294), `lib/wallet-analytics-descriptive.ts` (276/299), `components/vault/vanity-panel.tsx` (273/275). (`history-sanitize.ts`, `history-storage.ts`, `pool.ts`, `worker.ts`, `worker-log.ts`, `partial-key-recovery-panel.tsx`, and `partial-key-recovery-activity-log.tsx` were all reduced under caps.)
2. **`RULES.md §3` (API routes under 100 code lines)**:
   - **2** pre-existing API routes remain over 100 code lines: `app/api/recover/history/route.ts` (194/207) and `app/api/addresses/route.ts` (115/122). (New `app/api/secrets/recovery-templates/[runId]/route.ts` is 96 total lines.)
3. **`RULES.md §4` (Module boundaries — `lib/` must never import `store/`)**:
   - `lib/canonical-wallet-save.ts:2` (documented in `RULES.md §4`) and `lib/named-lists.ts:13` (undocumented in `RULES.md §4`). Zero `store/` imports in `lib/partial-key-recovery/` or `lib/db/`.
4. **`RULES.md §6` (One canonical save function)**:
   - 6 UI files (`generated-phrase-derive-step.tsx`, `recovery-result-card.tsx`, `safe-wallet-complete.tsx`, `wallet-form.tsx`, `import-private-key-dialog.tsx`, `upload-secrets-dialog.tsx`) still call `addWallet` or `postRemoteSecret` directly.
5. **`RULES.md §8` (`any`, `@ts-ignore`, casts)**:
   - `any`: **0**. `@ts-ignore` / `@ts-expect-error`: **0**. Type-name `as` casts (`as [A-Z]...`): **0** (lowercase/other casts were not separately enumerated).
6. **Build/tooling & remaining operational gaps**:
   - `next.config.ts:35-40` keeps `eslint.ignoreDuringBuilds: true` and `typescript.ignoreBuildErrors: true` (handled upfront in `package.json` `"build"` via `tsc --noEmit` + separate `npm run lint`).
   - `MONGODB_URI` is unset in this sandbox environment, so live MongoDB round-trips (`recovery_templates` 200 test) remain skipped locally.
   - `app/api/wordlist/progress/route.ts`, `app/api/vanity/runs/route.ts`, and `app/api/vanity/matches/route.ts` still call `resolveVanityUserId`; 6 collections lack explicit indexes (`ARCHITECTURE.md §12`).
   - `report/2026-12-22T07-33-06Z-fail-closed-auth-report.md` is 5 bytes from an earlier interrupted turn (not overwritten; superseded cleanly by `2026-12-23T11-10-11Z-api-route-handler-auth-report.md`).
   - `/app/applet` is not initialized as a git repository (`git diff --stat` exits `129`).
   - `console.(log|warn|error|info)` in `app/`, `components/`, `lib/`, `store/`, `hooks/`: **0** hits.
