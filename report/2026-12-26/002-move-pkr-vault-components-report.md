2026-12-26T04-34-53Z
# Move PKR & Recovery Components into `components/vault/partial-key-recovery/` (`v0.1.47`)

## What changed
- Confirmed the earlier stuck-workers / worker-cap parity regression is still fixed before touching any file (`test-pkr-vanity-worker-parity.tsx` `EXIT_PARITY:0`, `test-vanity-stop.ts` `EXIT_STOP:0`, `test-pkr-multi-job.ts` `EXIT_MJ:0`, `test-pkr-combined-coordinator.ts` `EXIT_CC:0`).
- Moved the 26 files in `components/vault/` whose names start with `partial-key-` (19 files) or `recovery-` (7 files) into `components/vault/partial-key-recovery/` with **file moves only** (no logic, export, or header-comment edits inside the moved files).
- Updated all 44 import statements referencing those 26 modules across 22 files (plus the 3 literal `checkedFiles` path strings in `scripts/test-pkr-worker-sample-log.tsx`).
- Left non-matching hooks/lab files (`use-partial-key-*`, `use-tx-public-key-resolver.ts`, `dlp-algorithm-lab.tsx`, `dlp-secp256k1-matrix.tsx`) in `components/vault/` as requested.
- Bumped `package.json` patch version from `0.1.46` to `0.1.47`.
- Updated `ARCHITECTURE.md` folder map (`components/vault/` `217` flat files, `components/vault/partial-key-recovery/` `26` files, `243` total under `components/vault/`) and feature 11 key-file paths, plus synced prior unreported on-disk counts (`lib/partial-key-recovery/` `45` files, `lib/` `336`, `scripts/` `124`).
- Updated `STATE.md` to `v0.1.47`.
- Note: previously saved on-disk changes from `v0.1.45` (per-domain barrel split in `lib/partial-key-recovery/`) and `v0.1.46` (same-session `updatedByDeviceId` fix + Force Resume UI) were verified together by the `v0.1.47` typecheck, lint, build, and test runs below.

## Reused
- `scripts/test-pkr-vanity-worker-parity.tsx`
- `scripts/test-vanity-stop.ts`
- `scripts/test-pkr-multi-job.ts`
- `scripts/test-pkr-combined-coordinator.ts`
- `scripts/test-pkr-worker-sample-log.tsx`
- `scripts/test-pkr-multi-pair-ui.tsx`
- `scripts/test-pkr-force-resume.tsx`
- `scripts/test-partial-key-recovery-history.tsx`
- `scripts/test-pkr-unified-repeat-offset.tsx`
- `scripts/test-bsgs-and-dlp-lab.tsx`
- `scripts/test-partial-key-recovery-ui.tsx`
- `GLOBAL-RULES.md`, `RULES.md`, `ARCHITECTURE.md`, `STATE.md`

## Changed
- **Moved 26 files** (`components/vault/<file>` -> `components/vault/partial-key-recovery/<file>`):
  1. `partial-key-multi-pair-card.tsx` (import paths updated)
  2. `partial-key-multi-pair-panel.tsx` (import paths updated)
  3. `partial-key-recovery-activity-log.tsx` (import paths updated)
  4. `partial-key-recovery-grid.tsx` (import paths updated)
  5. `partial-key-recovery-history-panel.tsx` (import paths updated)
  6. `partial-key-recovery-history-row.tsx`
  7. `partial-key-recovery-match-card.tsx`
  8. `partial-key-recovery-panel.tsx` (import paths updated)
  9. `partial-key-recovery-progress.tsx`
  10. `partial-key-recovery-resume-strip.tsx`
  11. `partial-key-recovery-route-client.tsx` (import paths updated)
  12. `partial-key-recovery-sample-row.tsx`
  13. `partial-key-recovery-shards.tsx`
  14. `partial-key-recovery-slot-editor.tsx`
  15. `partial-key-recovery-stats.tsx`
  16. `partial-key-recovery-target-bar.tsx`
  17. `partial-key-recovery-worker-card.tsx` (import paths updated)
  18. `partial-key-start-offset-control.tsx`
  19. `partial-key-worker-control.tsx`
  20. `recovery-cell.tsx`
  21. `recovery-grid.tsx` (import paths updated)
  22. `recovery-options-bar.tsx`
  23. `recovery-panel.tsx` (import paths updated)
  24. `recovery-result-card.tsx`
  25. `recovery-status-bar.tsx`
  26. `recovery-word-pool-input.tsx`
- **Updated callers (12 non-moved files)**:
  - `app/recover/page.tsx`
  - `app/recover/partial-key/page.tsx`
  - `components/vault/use-partial-key-recovery.ts`
  - `components/vault/use-partial-key-recovery-matches.ts`
  - `scripts/test-bsgs-and-dlp-lab.tsx`
  - `scripts/test-partial-key-recovery-history.tsx`
  - `scripts/test-partial-key-recovery-ui.tsx`
  - `scripts/test-pkr-force-resume.tsx`
  - `scripts/test-pkr-multi-pair-ui.tsx`
  - `scripts/test-pkr-unified-repeat-offset.tsx`
  - `scripts/test-pkr-vanity-worker-parity.tsx`
  - `scripts/test-pkr-worker-sample-log.tsx` (also updated 3 literal `checkedFiles` path strings)
- **Version & docs**:
  - `package.json` (`0.1.46` -> `0.1.47`)
  - `ARCHITECTURE.md`
  - `STATE.md`

## New
- Directory: `components/vault/partial-key-recovery/` (26 moved files)
- Report: `report/2026-12-26/002-move-pkr-vault-components-report.md`

## Literal evidence

### Pre-move stuck-workers / parity / stop / coordinator checks
```
PASS SSR fallback: Vanity cap=8, PKR getDefaultWorkerBudget()=8
PASS desktop 2-core: Vanity max=8, PKR single max=8, PKR Multi-Pair max=8 (Budget: 8w)
PASS desktop 8-core: Vanity max=8, PKR single max=8, PKR Multi-Pair max=8 (Budget: 8w)
PASS mobile 8-core coarse: Vanity max=6, PKR single max=6, PKR Multi-Pair max=6 (Budget: 6w)
ALL VANITY/PKR WORKER PARITY TESTS PASSED
EXIT_PARITY:0
...
OVERALL RESULT: ALL 3 SCENARIOS PASSED
EXIT_STOP:0
PASS budget: hardwareConcurrency - 1 (min 1)
PASS multi-job: maxConcurrent=2<=2, 3/3 isolated matches, queuing & checkpoints verified
PASS resume+stop+isolation: non-uniform stored shard ranges preserved, stop & target isolation verified
PASS empty-target: matchAddresses matched & scan-only job finished cleanly
PASS explicit workerCount N-worker shard split: 3w+3w queued under 4w budget, shards [0..85, 85..170, 170..256]
ALL PKR MULTI-JOB COORDINATOR TESTS PASSED
EXIT_MJ:0
PASS single-run panel synchronizes with Pair #1 in unified coordinator store
PASS combined worker budget enforced: 2 running (2w+2w=4w) and 1 queued under 4w budget
PASS freed worker budget auto-promotes queued pair to running
PASS shared checkpoints & history records stored for Pair #1 and Multi-Pair Queue
ALL COMBINED COORDINATOR & SHARED BUDGET TESTS PASSED
EXIT_CC:0
```

### Before/after import-path grep counts
- Before move: `COUNT: 26`, `TOTAL_HITS: 44`, `REL_HITS: 1` (non-import string `'0123456789abcdef'.split('')` in `partial-key-recovery-slot-editor.tsx:7`).
- Move execution: `MOVED_COUNT: 26`, `FILES_CHANGED: 22`, `IMPORT_REPLACEMENTS: 44`, `PATH_STRING_REPLACEMENTS: 3`, `DIFF_LINES: 141`.
- After move: `OLD_IMPORT_HITS: 0`, `NEW_IMPORT_HITS: 44`, `MOVED_DIR_FILES: 26`, `VAULT_FLAT_FILES: 217`, `REMAINING_MATCHING_IN_ROOT: 0`.
- Repo file counts: `app=51 vault_flat=217 vault_pkr=26 components_total=269 lib_pkr=45 lib_total=336 scripts=124 report=94`.
- Config grep (`tsconfig.json eslint.config.mjs .eslintrc.json next.config.ts package.json`): `NONE`.

### Full import-path diff (141 lines across 22 files)
```diff
@@ app/recover/page.tsx:5
- import { RecoveryPanel } from '@/components/vault/recovery-panel'
+ import { RecoveryPanel } from '@/components/vault/partial-key-recovery/recovery-panel'
@@ app/recover/partial-key/page.tsx:3
- import { PartialKeyRecoveryRouteClient } from '@/components/vault/partial-key-recovery-route-client'
+ import { PartialKeyRecoveryRouteClient } from '@/components/vault/partial-key-recovery/partial-key-recovery-route-client'
@@ components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx:6
- import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery-grid'
+ import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery/partial-key-recovery-grid'
@@ components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx:7
- import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-start-offset-control'
+ import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-recovery/partial-key-start-offset-control'
@@ components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx:8
- import { PartialKeyWorkerControl } from '@/components/vault/partial-key-worker-control'
+ import { PartialKeyWorkerControl } from '@/components/vault/partial-key-recovery/partial-key-worker-control'
@@ components/vault/partial-key-recovery/partial-key-multi-pair-panel.tsx:6
- import { PartialKeyMultiPairCard } from '@/components/vault/partial-key-multi-pair-card'
+ import { PartialKeyMultiPairCard } from '@/components/vault/partial-key-recovery/partial-key-multi-pair-card'
@@ components/vault/partial-key-recovery/partial-key-recovery-activity-log.tsx:6
- import { PartialKeyRecoveryWorkerCard } from '@/components/vault/partial-key-recovery-worker-card'
+ import { PartialKeyRecoveryWorkerCard } from '@/components/vault/partial-key-recovery/partial-key-recovery-worker-card'
@@ components/vault/partial-key-recovery/partial-key-recovery-grid.tsx:5
- import { PartialKeyRecoverySlotEditor } from '@/components/vault/partial-key-recovery-slot-editor'
+ import { PartialKeyRecoverySlotEditor } from '@/components/vault/partial-key-recovery/partial-key-recovery-slot-editor'
@@ components/vault/partial-key-recovery/partial-key-recovery-history-panel.tsx:6
- import { PartialKeyRecoveryHistoryRow } from '@/components/vault/partial-key-recovery-history-row'
+ import { PartialKeyRecoveryHistoryRow } from '@/components/vault/partial-key-recovery/partial-key-recovery-history-row'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:7
- import { PartialKeyRecoveryActivityLog } from '@/components/vault/partial-key-recovery-activity-log'
+ import { PartialKeyRecoveryActivityLog } from '@/components/vault/partial-key-recovery/partial-key-recovery-activity-log'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:8
- import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery-grid'
+ import { PartialKeyRecoveryGrid } from '@/components/vault/partial-key-recovery/partial-key-recovery-grid'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:9
- import { PartialKeyRecoveryHistoryPanel } from '@/components/vault/partial-key-recovery-history-panel'
+ import { PartialKeyRecoveryHistoryPanel } from '@/components/vault/partial-key-recovery/partial-key-recovery-history-panel'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:10
- import { PartialKeyRecoveryMatchCard } from '@/components/vault/partial-key-recovery-match-card'
+ import { PartialKeyRecoveryMatchCard } from '@/components/vault/partial-key-recovery/partial-key-recovery-match-card'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:11
- import { PartialKeyRecoveryProgress } from '@/components/vault/partial-key-recovery-progress'
+ import { PartialKeyRecoveryProgress } from '@/components/vault/partial-key-recovery/partial-key-recovery-progress'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:12
- import { PartialKeyRecoveryResumeStrip } from '@/components/vault/partial-key-recovery-resume-strip'
+ import { PartialKeyRecoveryResumeStrip } from '@/components/vault/partial-key-recovery/partial-key-recovery-resume-strip'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:13
- import { PartialKeyRecoveryShards } from '@/components/vault/partial-key-recovery-shards'
+ import { PartialKeyRecoveryShards } from '@/components/vault/partial-key-recovery/partial-key-recovery-shards'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:14
- import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-start-offset-control'
+ import { PartialKeyStartOffsetControl } from '@/components/vault/partial-key-recovery/partial-key-start-offset-control'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:15
- import { PartialKeyRecoveryStats } from '@/components/vault/partial-key-recovery-stats'
+ import { PartialKeyRecoveryStats } from '@/components/vault/partial-key-recovery/partial-key-recovery-stats'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:16
- import { PartialKeyRecoveryTargetBar } from '@/components/vault/partial-key-recovery-target-bar'
+ import { PartialKeyRecoveryTargetBar } from '@/components/vault/partial-key-recovery/partial-key-recovery-target-bar'
@@ components/vault/partial-key-recovery/partial-key-recovery-panel.tsx:17
- import { PartialKeyWorkerControl } from '@/components/vault/partial-key-worker-control'
+ import { PartialKeyWorkerControl } from '@/components/vault/partial-key-recovery/partial-key-worker-control'
@@ components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx:7
- import { PartialKeyMultiPairPanel } from '@/components/vault/partial-key-multi-pair-panel'
+ import { PartialKeyMultiPairPanel } from '@/components/vault/partial-key-recovery/partial-key-multi-pair-panel'
@@ components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx:8
- import { PartialKeyRecoveryPanel } from '@/components/vault/partial-key-recovery-panel'
+ import { PartialKeyRecoveryPanel } from '@/components/vault/partial-key-recovery/partial-key-recovery-panel'
@@ components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx:6
- import { PartialKeyRecoverySampleRow } from '@/components/vault/partial-key-recovery-sample-row'
+ import { PartialKeyRecoverySampleRow } from '@/components/vault/partial-key-recovery/partial-key-recovery-sample-row'
@@ components/vault/partial-key-recovery/recovery-grid.tsx:6
- import { RecoveryCell } from '@/components/vault/recovery-cell'
+ import { RecoveryCell } from '@/components/vault/partial-key-recovery/recovery-cell'
@@ components/vault/partial-key-recovery/recovery-panel.tsx:6
- import { RecoveryGrid } from '@/components/vault/recovery-grid'
+ import { RecoveryGrid } from '@/components/vault/partial-key-recovery/recovery-grid'
@@ components/vault/partial-key-recovery/recovery-panel.tsx:7
- import { RecoveryOptionsBar } from '@/components/vault/recovery-options-bar'
+ import { RecoveryOptionsBar } from '@/components/vault/partial-key-recovery/recovery-options-bar'
@@ components/vault/partial-key-recovery/recovery-panel.tsx:8
- import { RecoveryNoMatchCard, RecoveryResultCard } from '@/components/vault/recovery-result-card'
+ import { RecoveryNoMatchCard, RecoveryResultCard } from '@/components/vault/partial-key-recovery/recovery-result-card'
@@ components/vault/partial-key-recovery/recovery-panel.tsx:9
- import { RecoveryStatusBar } from '@/components/vault/recovery-status-bar'
+ import { RecoveryStatusBar } from '@/components/vault/partial-key-recovery/recovery-status-bar'
@@ components/vault/partial-key-recovery/recovery-panel.tsx:10
- import { RecoveryWordPoolInput } from '@/components/vault/recovery-word-pool-input'
+ import { RecoveryWordPoolInput } from '@/components/vault/partial-key-recovery/recovery-word-pool-input'
@@ components/vault/use-partial-key-recovery-matches.ts:6
- import type { PartialKeyMatchItem } from '@/components/vault/partial-key-recovery-match-card'
+ import type { PartialKeyMatchItem } from '@/components/vault/partial-key-recovery/partial-key-recovery-match-card'
@@ components/vault/use-partial-key-recovery.ts:5
- import type { RecoveryRunStatus } from '@/components/vault/partial-key-recovery-progress'
+ import type { RecoveryRunStatus } from '@/components/vault/partial-key-recovery/partial-key-recovery-progress'
@@ scripts/test-bsgs-and-dlp-lab.tsx:26
-     import('../components/vault/partial-key-recovery-panel'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-panel'),
@@ scripts/test-partial-key-recovery-history.tsx:19
-     import('../components/vault/partial-key-recovery-resume-strip'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-resume-strip'),
@@ scripts/test-partial-key-recovery-history.tsx:20
-     import('../components/vault/partial-key-recovery-history-panel'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-history-panel'),
@@ scripts/test-partial-key-recovery-ui.tsx:17
-     import('../components/vault/partial-key-recovery-panel'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-panel'),
@@ scripts/test-partial-key-recovery-ui.tsx:18
-     import('../components/vault/partial-key-recovery-match-card'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-match-card'),
@@ scripts/test-pkr-force-resume.tsx:6
- import { PartialKeyRecoveryHistoryRow } from '../components/vault/partial-key-recovery-history-row'
+ import { PartialKeyRecoveryHistoryRow } from '../components/vault/partial-key-recovery/partial-key-recovery-history-row'
@@ scripts/test-pkr-force-resume.tsx:7
- import { PartialKeyRecoveryResumeStrip } from '../components/vault/partial-key-recovery-resume-strip'
+ import { PartialKeyRecoveryResumeStrip } from '../components/vault/partial-key-recovery/partial-key-recovery-resume-strip'
@@ scripts/test-pkr-multi-pair-ui.tsx:36
-     import('../components/vault/partial-key-multi-pair-panel'),
+     import('../components/vault/partial-key-recovery/partial-key-multi-pair-panel'),
@@ scripts/test-pkr-unified-repeat-offset.tsx:7
- import { PartialKeyStartOffsetControl } from '../components/vault/partial-key-start-offset-control'
+ import { PartialKeyStartOffsetControl } from '../components/vault/partial-key-recovery/partial-key-start-offset-control'
@@ scripts/test-pkr-unified-repeat-offset.tsx:8
- import { PartialKeyRecoveryStats } from '../components/vault/partial-key-recovery-stats'
+ import { PartialKeyRecoveryStats } from '../components/vault/partial-key-recovery/partial-key-recovery-stats'
@@ scripts/test-pkr-vanity-worker-parity.tsx:24
-     import('../components/vault/partial-key-recovery-route-client'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-route-client'),
@@ scripts/test-pkr-worker-sample-log.tsx:22
-     import('../components/vault/partial-key-recovery-worker-card'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-worker-card'),
@@ scripts/test-pkr-worker-sample-log.tsx:23
-     import('../components/vault/partial-key-recovery-activity-log'),
+     import('../components/vault/partial-key-recovery/partial-key-recovery-activity-log'),
@@ scripts/test-pkr-worker-sample-log.tsx:180
-       'components/vault/partial-key-recovery-activity-log.tsx',
+       'components/vault/partial-key-recovery/partial-key-recovery-activity-log.tsx',
@@ scripts/test-pkr-worker-sample-log.tsx:181
-       'components/vault/partial-key-recovery-sample-row.tsx',
+       'components/vault/partial-key-recovery/partial-key-recovery-sample-row.tsx',
@@ scripts/test-pkr-worker-sample-log.tsx:182
-       'components/vault/partial-key-recovery-worker-card.tsx',
+       'components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx',
```

### Post-move tests
```
EXIT_LOG:0      (test-pkr-worker-sample-log.tsx: ALL WORKER SAMPLE LOG TESTS PASSED)
EXIT_MPUI:1     (test-pkr-multi-pair-ui.tsx:81 AssertionError '1' !== '4' — pre-existing; see Problems)
EXIT_PARITY:0   (test-pkr-vanity-worker-parity.tsx: ALL VANITY/PKR WORKER PARITY TESTS PASSED)
EXIT_FR:0       (test-pkr-force-resume.tsx: ALL PKR SAME-SESSION & FORCE RESUME TESTS PASSED)
EXIT_HIST:0     (test-partial-key-recovery-history.tsx: ALL PKR HISTORY TESTS PASSED)
EXIT_URO:0      (test-pkr-unified-repeat-offset.tsx: ALL PKR UNIFIED / MAX-REPEAT / START-OFFSET TESTS PASSED)
EXIT_BSGS:0     (test-bsgs-and-dlp-lab.tsx: cases 1–5 PASSED)
EXIT_UI:0       (test-partial-key-recovery-ui.tsx: cases 1–4 PASSED)
```

### Typecheck, Lint, Build, and Dev Server
```
timeout 120 ./node_modules/.bin/tsc --noEmit --pretty false; echo EXIT_TSC:$?
EXIT_TSC:0

timeout 180 npm run lint; echo EXIT_LINT:$?
> ledgerly@0.1.47 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0

timeout 240 npm run build; echo EXIT_BUILD:$?
> ledgerly@0.1.47 build
> rm -rf .next && NODE_ENV=production tsc --noEmit && NODE_ENV=production SKIP_NEXT_TYPECHECK=1 NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=768" next build --experimental-build-mode compile && NODE_OPTIONS="--max-old-space-size=768" next build --experimental-build-mode generate
   ▲ Next.js 15.5.29
 ✓ Compiled successfully in 81s
 ✓ Generating static pages (44/44)
EXIT_BUILD:0

{"version":"0.1.47","sha":"dev","buildId":"0.1.47-dev-20261226T043407Z","buildTime":"2026-12-26T04:34:07.393Z"}
VERSION_HTTP:200
LOGIN_HTTP:200
PKR_HTTP:302
```

### `sha256sum` of changed files
```
f8a70c1b70c5fc8aa6e5d845bf611de754137db0a0a5f9e487ff8d6ac3eaccdc  package.json
73651bf862a81894d54952c624f7e98117899e3fc55824e125b5ff255abf2e24  app/recover/page.tsx
04f9b1e40e55706250b80df0d91b4746966f1b8e0eec57bae60500c454dc0799  app/recover/partial-key/page.tsx
da2d8d8004142fc6ffe9188f609f02a97faad353c124cebd2aa0b3e3d1675c9f  components/vault/use-partial-key-recovery.ts
ae790cd29c55f0e4130d20e681f20ac73ebb23bf31b7ac2256f277cfa0a5eddf  components/vault/use-partial-key-recovery-matches.ts
049466b6c5f45fcbd398ad6b49b432607d2bb50972de190a94f800419d4024bd  scripts/test-bsgs-and-dlp-lab.tsx
0b66ff00dbfe01e18febd999e7ce20ed278d907a93cec82a4ce8bf90759ce5af  scripts/test-partial-key-recovery-history.tsx
a4ead180ce6f20bfb322416e22b37faa99cd0e2652cb92f820fbddc00fa3b151  scripts/test-partial-key-recovery-ui.tsx
cc92b212e552a9c1332b942574b389d4192350d10aa158aa36c1baef418ea171  scripts/test-pkr-force-resume.tsx
84b454e964e36c27ec6be647256b14020226ee99da3e2c276599430473a76316  scripts/test-pkr-multi-pair-ui.tsx
b103850dfb252a5245fbef0d6312cdc84143cacadca3f5f3fd515b4be20e3da0  scripts/test-pkr-unified-repeat-offset.tsx
aaf2ad0aaf846c3586c86b6402d58a0ceed50dd815e3de66261e28c7bebc93a5  scripts/test-pkr-vanity-worker-parity.tsx
ccbc24191fffe99140706514b6debff3e6a181fe251af6d3da4430298c6fe961  scripts/test-pkr-worker-sample-log.tsx
9c80b0186a5e25b83d7dde3508e28356ef4604d8a46948773d10c5d960d7804b  components/vault/partial-key-recovery/partial-key-multi-pair-card.tsx
0508c4f99353aaa3f2e8f1a60c25e21e92d620e7e90728e1fc710ddbff54fe69  components/vault/partial-key-recovery/partial-key-multi-pair-panel.tsx
aba17eafcadb5c73c51c74911cb44bf38102adea3825711c71167aa18dceb407  components/vault/partial-key-recovery/partial-key-recovery-activity-log.tsx
f9f2e6b2d8c0d6606c5f02fc229b5f9c9c5932778f0fe6a7549c032fce8acb6b  components/vault/partial-key-recovery/partial-key-recovery-grid.tsx
a7b15712fa328673eef7d0ca388fd77c65f648bb70dd8c3fdd3fe284f1817b32  components/vault/partial-key-recovery/partial-key-recovery-history-panel.tsx
1e62264ea96977bca803bc9dd9e5d251b7f20addb3d2426662d99a9582ca0490  components/vault/partial-key-recovery/partial-key-recovery-panel.tsx
3fc11e66577a011a1c0c1f06d0ebbf11b1866381c0044a7be199f63daab79ccb  components/vault/partial-key-recovery/partial-key-recovery-route-client.tsx
87aa7996f96759831231326d6910ab71cb0e109db11a1749f100c6157d103575  components/vault/partial-key-recovery/partial-key-recovery-worker-card.tsx
5cb33c947deb874d89b8913201dc6c193417eb6331cfee5d65188ffb13fe3bc5  components/vault/partial-key-recovery/recovery-grid.tsx
93e6f662b8526e9e2a86a5633045f1164ddb1ca2d644ecaf09a0963c098255e6  components/vault/partial-key-recovery/recovery-panel.tsx
```

## Problems
- `scripts/test-pkr-multi-pair-ui.tsx:81` failed with `AssertionError: '1' !== '4'` (`wInput1.value` for Pair #1). Cause: pre-existing bug in `store/partial-key-coordinator.ts:136` where Pair #1 initializes with `workerCount: getVanitySessionWorkerCap().defaultWorkerCount` (`1` on a 2-core Node container at module import time) rather than synchronizing with the `hardwareConcurrency={5}` (`budget = 4`) prop passed to `<PartialKeyMultiPairPanel />`. Not modified in this turn because the prompt mandates file moves only with zero logic changes.
- `/app/applet` is not initialized as a git repository (`git diff --stat` unavailable); full import-path diff was captured explicitly above.
- `MONGODB_URI`, `MONGODB_DB`, and `SITE_PASSCODE` are unset in this sandbox, so live MongoDB round-trips remain unverified.
- No separate `bun x tsc` run was used to avoid container filesystem hangs observed in earlier sessions; used `./node_modules/.bin/tsc --noEmit --pretty false`, `npm run lint`, and `npm run build` strictly sequentially.

## Noticed
1. Line-1 header comments inside the 26 moved files still read `// components/vault/<file> — ...` (intentionally untouched to keep changes strictly import-path-only during the move).
2. `store/partial-key-coordinator.ts:136` and `139` (`setBudget`) do not raise Pair #1's default `workerCount` when `setBudget()` updates the coordinator budget on mount (`usePartialKeyMultiJobs`), which is why `test-pkr-multi-pair-ui.tsx:81` saw `1` instead of `4` while Pairs #2/#3 saw `4`.
3. `components/vault/` still contains 217 flat files (including `use-partial-key-*`, `use-tx-public-key-resolver.ts`, and `dlp-*`); those can be grouped in future targeted move turns if desired.

## Next step
- Fix `store/partial-key-coordinator.ts:136/139` so Pair #1's initial `workerCount` matches `hardwareConcurrency` / `setBudget` when unchanged by the user, re-run `scripts/test-pkr-multi-pair-ui.tsx`.
- Merge `app/recover/partial-key` into the single-view `Multi-Pair Queue` (removing the duplicate top `PartialKeyRecoveryPanel` while keeping Pair #1 loaded on page load) and collapse each pair card's 64-slot grid behind an `"Edit template"` toggle (from the interrupted preceding turn request).
- Update line-1 file-header comments in `components/vault/partial-key-recovery/` if desired in a docs-only cleanup.
