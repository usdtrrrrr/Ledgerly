2026-12-24T10-36-59Z
# Move 82 Legacy Flat Reports into Daily UTC Subfolders

## What changed
- Verified zero collisions (`COLLISION_CHECK_OK:82`) and moved all **82** legacy flat files in `report/` into `report/YYYY-MM-DD/` subfolders using `mv` (`/app/applet` is not a git repository; filenames kept unchanged; zero overwrites; zero edits inside existing reports; zero code changes; no version bump).
- Fixed all 3 old flat `report/` path references in `STATE.md` (lines 15, 16, and 44) and updated `ARCHITECTURE.md` (§ 2 & § 6).

## Reused
- `STATE.md`, `ARCHITECTURE.md`, existing `report/2026-12-24/` folder (`3` reports already present).

## Changed
- `STATE.md`
- `ARCHITECTURE.md`
- Moved 82 files from `report/<UTC-ts>-*.md` to `report/YYYY-MM-DD/<UTC-ts>-*.md`.

## New
- `report/2026-12-24/001-move-legacy-reports-report.md`

## Literal evidence
- Before flat count: `82` (`report/2026-12-24/` already had `3` files).
- Collision check: `COLLISION_CHECK_OK:82`.
- Move result: `MOVED:82`.
- After flat count: `0`; total files in `report/`: `85` (before this run's new `NNN` reports).
- Old references found before fix: `STATE.md:15`, `STATE.md:16`, `STATE.md:44` (all updated to `report/YYYY-MM-DD/...`).
- `/app/applet` is not a git repository (`git diff --stat` exits `129`).

## Problems
- None for the file move itself.

## Noticed
1. `report/2026-12-22/2026-12-22T07-33-06Z-fail-closed-auth-report.md` remains 5 bytes from an earlier interrupted run (preserved unmodified).
2. `/app/applet` is not initialized as a git repo, preventing `git mv` and `git diff --stat`.

## Next step
- Follow `report/YYYY-MM-DD/NNN-<topic>-report.md` for all subsequent reports.
