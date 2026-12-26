2026-12-26T05-39-51Z
# Initialize Git Repository & Baseline Commit (`v0.1.49`, no version bump)

## What changed
- Initialized a Git repository at `/app/applet` on branch `main` (`git init -b main`).
- Reused the existing `.gitignore` (already covering `node_modules/`, `.next/`, `.env*` while keeping `!.env.example`, `*.tsbuildinfo`, `*.pem`, and `.aistudio/`) without modifying it.
- Added global `safe.directory /app/applet` because the shell runs as `uid=0(root)` while `/app/applet` is owned by `appuser:appuser` (Git 2.34 dubious-ownership check).
- Set repo-local commit identity (`Ledgerly Maintainer <maintainer@ledgerly.local>`) without modifying global user identity or exposing personal email addresses.
- Verified zero ignored or secret files were staged (`SENSITIVE_OR_IGNORED_STAGED:0`, `926` files staged) and committed the current working tree as the baseline commit `ca5837411b5ab9db16c74eee9676763f6736f133`.
- Verified `git status`, `git log`, and `git diff --stat` all exit `0`.
- Ticked `ROADMAP.md` item 6 (`[x] [S] Initialize git...`).
- **Read-only to application code; no version bump** (`package.json` remains `"0.1.49"`).

## Reused
- Existing `.gitignore` (`36` lines; verified ignoring `node_modules`, `.next`, `.env`, `.env.local`, and `tsconfig.tsbuildinfo`, while keeping `.env.example` tracked).
- `GLOBAL-RULES.md`, `RULES.md`, `ARCHITECTURE.md`, `STATE.md`, `ROADMAP.md`.

## Changed
- `STATE.md`: recorded git initialization, baseline commit `ca58374`, updated report count to `97`, ticked `ROADMAP.md` item 6, removed the "not initialized as a git repository" known issue.
- `ROADMAP.md`: marked item 6 `[x]`.

## New
- `.git/` (repository initialized on branch `main` with baseline commit `ca5837411b5ab9db16c74eee9676763f6736f133`)
- `report/2026-12-26/004-git-init-baseline-report.md` (this report)

## Literal evidence

### `.gitignore` (existing, unchanged)
```text
# Dependencies
node_modules/
.pnp
.pnp.*
.yarn/*

# Build output & caches
.next/
.next-verify/
out/
build/
dist/
coverage/
*.tsbuildinfo
.vercel/
.netlify/

# Environment files (keep example)
.env*
!.env.example

# Logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
logs/

# OS & local tooling files
.DS_Store
Thumbs.db
Desktop.ini
*.pem
.aistudio/
```

### `git check-ignore` & staged-file safety check
```text
.gitignore:2:node_modules/	node_modules
.gitignore:8:.next/	.next
.gitignore:19:.env*	.env
.gitignore:19:.env*	.env.local
.gitignore:14:*.tsbuildinfo	tsconfig.tsbuildinfo
ENV_EXAMPLE_TRACKED:1
STAGED_COUNT:926
SENSITIVE_OR_IGNORED_STAGED:0
```

### `git status`
```text
On branch main
nothing to commit, working tree clean
EXIT_STATUS:0
```

### `git log`
```text
ca58374 (HEAD -> main) chore: initialize git repository baseline (v0.1.49)
EXIT_LOG_ONELINE:0

commit ca5837411b5ab9db16c74eee9676763f6736f133
Author:     Ledgerly Maintainer <maintainer@ledgerly.local>
AuthorDate: Sat Dec 26 05:39:47 2026 +0000
Commit:     Ledgerly Maintainer <maintainer@ledgerly.local>
CommitDate: Sat Dec 26 05:39:47 2026 +0000

    chore: initialize git repository baseline (v0.1.49)

 926 files changed, 140474 insertions(+)
EXIT_LOG_FULL:0
```

### `git diff --stat`
```text
EXIT_DIFF_STAT:0
```
*(Empty output as expected because the working tree matches baseline commit `ca58374`.)*

### Collision check
```text
COLLISION_CHECK_OK:004
```

### Typecheck / Lint / Build
Not re-run because this task is read-only to application code, config, and dependencies (last verified clean on `v0.1.49` in `report/2026-12-26/003-pkr-worker-sync-single-view-maxrepeat-report.md`: `EXIT_TSC:0`, `EXIT_LINT:0`, `EXIT_BUILD:0`).

## Problems
- First `git status` / `git diff --cached` attempt failed with `fatal: detected dubious ownership in repository at '/app/applet'` (`EXIT_STATUS:128`) because `.git/` was created as `root:root` inside `appuser`-owned `/app/applet`. Resolved via `git config --global --add safe.directory /app/applet`.

## Noticed
- `.gitignore` was already complete (covering `node_modules/`, `.next/`, `.env*` except `.env.example`, `*.tsbuildinfo`, `*.pem`, `.aistudio/`).
- No remote repository (`origin`) is configured yet; commits are local to `/app/applet/.git`.
- `git check-ignore -v .aistudio` returned no match when queried without a trailing slash (no `.aistudio` directory existed at repo root during `git add -A`, so nothing from it was staged).

## Next step
- Future code/UI/config tasks can now run `git diff --stat` and commit directly per `RULES.md §9`.
- Optionally add a private remote (`git remote add origin ...`) if off-box backup of history is wanted.
- Continue `ROADMAP.md` "Now: protect what exists" items (bind dev/start to `127.0.0.1`, backup/restore test, enforce type/lint errors in `next.config.ts`).
