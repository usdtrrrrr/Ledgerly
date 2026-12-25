2026-12-24T10-36-59Z
# Vanity Exclusion Rules Part 2 (Worker Pipeline + Digest Fast-Path + UI) & Clean Build / Dev Server Recovery

## What changed
- Wired `compileVanityExclusions` / `isAddressExcluded` from `lib/vanity-exclusions.ts` into the Vanity worker pipeline (`lib/vanity.ts`, `lib/vanity-worker.ts`, `lib/vanity-seed-worker.ts`, `lib/vanity-pool.ts`, `lib/vanity-seed-pool.ts`, `lib/vanity-runner.ts`) with a new pure digest fast-path helper `lib/vanity-exclusion-digest.ts` (142 lines) checking `maxRepeat`, `prefix`, and `suffix` directly on `digest[12..31]` nibbles without string allocation when active.
- Added standalone `components/vault/vanity-exclusions-panel.tsx` (**134** lines, within 80–150 cap), mounted in `app/vanity/page.tsx`, saving validated rules to `localStorage` (`ledgerly.vanity.exclusions.v1`). **`components/vault/vanity-panel.tsx` was left completely untouched (274 lines).**
- Verified full `npm run build` (`EXIT_BUILD:0`, compiled in 65s, 44/44 static pages generated), cleared production `.next` cache (`NEXT_CLEARED:0`), and restarted the dev server cleanly via `restart_dev_server`.
- Ticked `ROADMAP.md` item 15 `[x]`.

## Reused
- `lib/vanity-exclusions.ts`, `lib/vanity-byte-matcher.ts` (`digestToAddressLowerBody`), `lib/vanity.ts`, `lib/vanity-worker.ts`, `lib/vanity-seed-worker.ts`, `lib/vanity-pool.ts`, `lib/vanity-seed-pool.ts`, `lib/vanity-runner.ts`, `app/vanity/page.tsx`.

## Changed
- `lib/vanity.ts`, `lib/vanity-worker.ts`, `lib/vanity-seed-worker.ts`, `lib/vanity-pool.ts`, `lib/vanity-seed-pool.ts`, `lib/vanity-runner.ts`, `app/vanity/page.tsx`, `ROADMAP.md`, `package.json` (`0.1.38`).

## New
- `lib/vanity-exclusion-digest.ts` (142 lines)
- `components/vault/vanity-exclusions-panel.tsx` (134 lines)
- `scripts/test-vanity-exclusions-worker.tsx`
- `report/2026-12-24/004-vanity-exclusions-part2-and-build-report.md`

## Literal evidence
- `bun scripts/test-vanity-exclusions.ts`: `EXIT_EXCL:0`.
- `bun scripts/test-vanity-exclusions-worker.tsx`: `EXIT_EXCL_W:0` (digest fast-path parity, stepper skipping, `verifyAndFormatMatch` rejection, and `VanityExclusionsPanel` UI add/validate/persist/remove).
- Boundary grep (`store/`, `components/`, `app/`, `@ts-ignore`, `: any`, `as [A-Z]`): `EXIT_BOUNDARY:1` (0 hits).
- `timeout 180 bun x tsc --noEmit --pretty false`: `EXIT_TYPECHECK:0`.
- `lint_applet`: passed all 4 eslint targets.
- `timeout 240 npm run build`: `EXIT_BUILD:0` (`Compiled successfully in 65s`, `Generating static pages (44/44)`).
- `rm -rf .next`: `NEXT_CLEARED:0`; `restart_dev_server`: `Dev server restarted successfully`.

## Problems
- Prior container hung under RAM pressure when running `tsc` concurrently with `bun` tests while idle `next-server` held ~2.1 GB of 4 GB RAM; after container restart (3,991 MB free RAM), `typecheck`, `lint`, and `npm run build` all completed cleanly.

## Noticed
1. `lib/vanity-seed-worker.ts` (201 lines), `lib/vanity-runner.ts` (206 lines), `lib/vanity-pool.ts` (214 lines), and `lib/vanity-seed-pool.ts` (217 lines) sit slightly over 200 total lines (comments/blank lines included).
2. `VanityExclusionsPanel` rules apply on next run start via `localStorage` without modifying `vanity-panel.tsx`; live mid-run updates would require wiring `VANITY_EXCLUSIONS_EVENT` inside `vanity-panel.tsx`.

## Next step
- Continue `ROADMAP.md` "Now: protect what exists" items (2, 3, 5, 6; item 4 awaits owner decision).
