# Daily UTC Report Subfolder Layout (`report/YYYY-MM-DD/`) Report

Generated: `2026-12-24T08-46-07Z`
App version: `0.1.35` (`package.json`, doc layout change itself requires no separate bump per `RULES.md §10`)

## What changed
- Updated the repository's reporting storage convention from flat `report/` to daily UTC subfolders `report/YYYY-MM-DD/` for all new runs, created via `mkdir -p report/$(date -u +%Y-%m-%d)` with filenames `<UTC-timestamp>-<topic>-report.md` (never overwrite).
- Left all **82** existing legacy flat report files in `report/` untouched in place (zero files moved or deleted).
- Confirmed `eslint.config.mjs` already ignores `"report/**"` (covers nested daily subfolders automatically).

## Reused
- `eslint.config.mjs` line 11 (`"report/**"`)
- Existing UTC timestamp format `date -u +%Y-%m-%dT%H-%M-%SZ`

## Changed
- `GLOBAL-RULES.md` (§ Reporting): updated to specify daily UTC subfolders `mkdir -p report/$(date -u +%Y-%m-%d)` and `report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md` without overwriting or moving legacy flat files.
- `RULES.md` (§ 9): updated report path rule to match daily UTC subfolders and preserve the 82 legacy flat files.
- `ARCHITECTURE.md` (§ 2 folder map line 25 & § 6 line 171): updated `report/` description and verification/reporting convention.
- `STATE.md`: updated `report/` layout, counts (82 legacy flat files + daily UTC folder `report/2026-12-24/`), and recent verified state.

## New
- `report/2026-12-24/2026-12-24T08-46-05Z-multi-pair-optional-target-report.md`
- `report/2026-12-24/2026-12-24T08-46-06Z-vanity-exclusions-part1-report.md`
- `report/2026-12-24/2026-12-24T08-46-07Z-report-daily-folder-report.md`

## Literal evidence
Before grep (`grep -rnIE 'report/' . --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=report`):
```text
./eslint.config.mjs:11:    ignores: [".next/**", ".next-*/**", "node_modules/**", ".aistudio/**", "public/**", "report/**", "docs/**"],
./RULES.md:72:- Reports in `report/` use timestamp-first filenames (`<UTC-timestamp>-<topic>.md`) and never overwrite existing files.
./STATE.md:7:... 83 files in `report/` (all matching `YYYY-MM-DDTHH-MM-SSZ-*-report.md`) ...
./STATE.md:12:... See `report/2026-12-24T07-43-53Z-rate-limit-invalid-count-report.md`.
./STATE.md:13:... documented in `report/2026-12-24T07-38-54Z-live-mongo-rate-limit-verification-report.md`.
./STATE.md:40:   - `report/2026-12-22T07-33-06Z-fail-closed-auth-report.md` is 5 bytes ...
./ARCHITECTURE.md:25:| `report/` | 58+ | Append-only timestamped run reports |
./ARCHITECTURE.md:171:... save a new timestamped report in `report/` every run; update `STATE.md` every run.
./GLOBAL-RULES.md:30:- Never report in chat. Create a NEW file in report/ every run; never overwrite.
```

Legacy flat count (`find report -maxdepth 1 -type f | wc -l`):
```text
82
```

After grep (policy/config lines updated; historical report references in `STATE.md` preserved pointing to actual legacy flat files):
```text
./GLOBAL-RULES.md:30:- Never report in chat. Create a NEW file in a daily UTC subfolder every run; never overwrite and do not move legacy flat files in `report/`.
./GLOBAL-RULES.md:32:  `mkdir -p report/$(date -u +%Y-%m-%d)` and `date -u +%Y-%m-%dT%H-%M-%SZ`
./GLOBAL-RULES.md:33:  Path = `report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md`.
./RULES.md:72:- New reports use daily UTC subfolders created via `mkdir -p report/$(date -u +%Y-%m-%d)` with timestamp-first filenames (`report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md`), never overwrite existing files, and leave the 82 legacy flat files in `report/` untouched.
./ARCHITECTURE.md:25:| `report/` | 82 legacy + `YYYY-MM-DD/` | Append-only timestamped run reports (82 legacy flat files + daily UTC subfolders `report/YYYY-MM-DD/` for new runs) |
./ARCHITECTURE.md:171:- **Verification & versioning (`RULES.md §9–10`, `GLOBAL-RULES.md`)**: Bump `package.json` patch version for code/UI/config changes (docs/reports/offline scripts exempt). Run `typecheck`, `lint`, and `build`; create daily subfolder `mkdir -p report/$(date -u +%Y-%m-%d)` and save a new timestamped report `report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md` every run (no overwrite; 82 legacy flat files stay in `report/`); update `STATE.md` every run.
./eslint.config.mjs:11:    ignores: [".next/**", ".next-*/**", "node_modules/**", ".aistudio/**", "public/**", "report/**", "docs/**"],
EXIT_GREP:0
```

SHA-256 checksums of edited docs:
```text
f88438c80224e2783f91732e1cfda3dd406e3bd977ff4b402544190b480e597a  GLOBAL-RULES.md
024ca94c9c8896565b9c63426e3e55e268b97a28376d773436dfe73fa8367be7  RULES.md
1a0494d327fc3120c03f51ae4a693e006b1f5d3a6d644653938d769f264a1f3f  ARCHITECTURE.md
```

`git diff --stat`:
```text
warning: Not a git repository. Use --no-index to compare two paths outside a working tree
EXIT_GIT:129
```

## Problems
- `/app/applet` is not a git repository (`git diff --stat` exits `129`).
- Prior `STATE.md` listed `83` files in `report/`, while the actual legacy flat file count on disk was `82`. Corrected in `STATE.md` (`82` legacy flat + `3` new in `report/2026-12-24/` = `85` total).

## Noticed
1. `STATE.md` keeps inline paths to a few legacy flat reports (e.g., `2026-12-24T07-43-53Z-...`), which remain valid since legacy files were not moved.
2. `ARCHITECTURE.md` line 25 previously said `58+` reports; updated to `82 legacy + YYYY-MM-DD/`.
3. Initializing git (`ROADMAP.md` item 6) would let future reports include real `git diff --stat` output instead of exit `129`.

## Next step
- Use `mkdir -p report/$(date -u +%Y-%m-%d)` and write all future reports to `report/YYYY-MM-DD/<UTC-timestamp>-<topic>-report.md`.
