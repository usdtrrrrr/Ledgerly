2026-12-24T10-36-59Z
# Switch New Report Filenames to Daily Per-Folder NNN Sequence

## What changed
- Updated `GLOBAL-RULES.md` (§ Reporting), `RULES.md` (§ 9), and `ARCHITECTURE.md` (§ 2 & § 6) so all new reports use `report/YYYY-MM-DD/NNN-<topic>-report.md` (`001`, `002`, ..., highest existing `NNN` in that date folder + 1), with explicit collision avoidance (never overwrite or reuse a number) and full UTC timestamp required on **line 1** of every new report.
- Left all previously reorganized files unrenamed. No code changes, no version bump.

## Reused
- `GLOBAL-RULES.md`, `RULES.md`, `ARCHITECTURE.md`.

## Changed
- `GLOBAL-RULES.md` (§ Reporting)
- `RULES.md` (§ 9)
- `ARCHITECTURE.md` (§ 2 & § 6)

## New
- `report/2026-12-24/002-report-nnn-naming-report.md`

## Literal evidence
- Example new filename: `report/2026-12-24/001-move-legacy-reports-report.md`.
- Line 1 format verified: `2026-12-24T10-36-59Z`.
- Previous rule text (`GLOBAL-RULES.md`): `Path = report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md.`
- New rule text (`GLOBAL-RULES.md`): `Path = report/YYYY-MM-DD/NNN-<topic>-report.md (e.g. report/2026-12-24/001-example-report.md).` + collision-avoidance step verifying `[ ! -e ... ]` and unused prefix `${next}-`.

## Problems
- None.

## Noticed
1. Mixing older timestamp-prefixed files with `NNN-` files in `report/2026-12-24/` works cleanly with the `sed -n 's/^\([0-9][0-9][0-9]\)-.*/\1/p'` parser because legacy files start with `2026-` (4 digits) rather than 3 digits followed by `-`.

## Next step
- Use `NNN-<topic>-report.md` for all subsequent reports in this workspace.
