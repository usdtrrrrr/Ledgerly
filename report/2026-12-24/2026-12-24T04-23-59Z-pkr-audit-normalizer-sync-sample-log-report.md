# Partial Key Recovery — Shared Normalizer, Server Template Sync & Sample Log Audit (`v0.1.28`–`v0.1.29`)

UTC timestamp: `2026-12-24T04-23-59Z`

## What changed
- Completed and verified **shared target/pubkey/TX normalization (`v0.1.28`)** in Partial Key Recovery (`lib/partial-key-recovery/target-normalizer.ts`):
  - Accepts EVM target address, compressed (`02`/`03` + 64 hex) or uncompressed (`04` + 128 hex) secp256k1 public key, and 64-hex TX hash with or without `0x`/`0X`, ignoring surrounding whitespace.
  - Replaced duplicate/silent parsers in `batch-affine-math.ts`, `engine-selector.ts`, `worker-runner.ts`, `worker.ts`, `pool.ts`, `history-sanitize.ts`, `history-storage.ts`, `use-partial-key-recovery.ts`, and `app/api/recover/history/route.ts` with `validateRecoveryTargetFields` / `normalize*Input` / `canonicalTargetKey`. Invalid non-empty targets now emit worker/pool errors or HTTP `400` instead of being silently ignored, and invalid pubkey/TX inputs in `PartialKeyRecoveryTargetBar` no longer trigger a misleading `"Invalid address"` state on valid EVM addresses.
  - Collapses old mixed-prefix (`0x` vs bare) and mixed-case history records under one canonical target group and search match.
- Audited and fixed **MongoDB `recovery_templates` sync (`B1`)**, **server template auto-sync + two-client resume (`B2`)**, and **worker sample log (`B3`)** (`v0.1.29`):
  - Added `fillIn: indexToFillIn(res.latestIndex, activeSlots)` (reusing `lib/partial-key-recovery/enumerator.ts`) and lowered `MAX_MESSAGES_PER_SEC_CAP = 4` inside the real dedicated Web Worker `lib/partial-key-recovery/worker.ts`, closing the gap where previously only `worker-runner.ts` populated `fillIn`.
  - Moved `formatElapsedLabel` and `RECOVERY_SAVE_STATE_LABEL` into `lib/partial-key-recovery/sample-format.ts` (`65` lines), displayed `snapshot.blankPositionsLabel` in the `PartialKeyRecoveryActivityLog` header as well as expanded `PartialKeyRecoveryWorkerCard` sample headers, included sample `timeText` in the collapsed worker card preview, brought `partial-key-recovery-activity-log.tsx` to `142` lines (`80–150` component cap) and `worker-log.ts` to `193` lines (`<= 200` file cap), and bumped `package.json` patch to `0.1.29`.
  - Verified `RULES.md §5`, `lib/db/recovery-templates-db.ts` (`95` lines), `app/api/secrets/recovery-templates/[runId]/route.ts` (`96` lines `< 100`), `app/api/recover/history/route.ts` cascade delete (`deleteRecoveryTemplateByRunId` / `deleteRecoveryTemplatesByUser`), removal of `"Save template on this device"` checkbox/warning, one-time upload + clear of `PKR_TEMPLATES_KEY` & `PKR_SAVE_TEMPLATES_KEY` (`template-sync.ts`), 5-minute active-elsewhere Resume blocking (`isRunActiveElsewhereRecently`), monotonic `updatedAt` checkpoint protection, and `"Not synced"` failure reporting.

## Reused
- `lib/partial-key-recovery/target-normalizer.ts` (`normalizeTargetAddressInput`, `normalizePublicKeyInput`, `normalizeTxHashInput`, `detectAndNormalizePubKeyOrTx`, `canonicalTargetKey`, `validateRecoveryTargetFields`)
- `lib/partial-key-recovery/enumerator.ts` (`indexToFillIn`, `materializePrivateKey`)
- `lib/partial-key-recovery/sample-format.ts` (`diffFillInChars`, `formatBlankPositionsHeader`, `formatSampleTimeText`, `formatElapsedLabel`, `RECOVERY_SAVE_STATE_LABEL`)
- `lib/auth/secret-auth.ts` (`authenticateSecretRoute`, `checkSecretRateLimit`), `lib/auth/cookie-policy.ts` (`verifyCsrfOrigin`), and `app/api/secrets/[id]/route.ts` pattern for `app/api/secrets/recovery-templates/[runId]/route.ts`
- `lib/db/recovery-templates-db.ts`, `lib/partial-key-recovery/template-sync.ts`, `lib/partial-key-recovery/history-storage.ts`, `lib/partial-key-recovery/history-sync.ts`, `lib/partial-key-recovery/history-grouping.ts`

## Changed
- `v0.1.28`: `lib/partial-key-recovery/target-normalizer.ts`, `lib/partial-key-recovery/batch-affine-math.ts`, `lib/partial-key-recovery/engine-selector.ts`, `lib/partial-key-recovery/worker-runner.ts`, `lib/partial-key-recovery/pool.ts`, `lib/partial-key-recovery/history-sanitize.ts`, `lib/partial-key-recovery/history-storage.ts`, `lib/partial-key-recovery/index.ts`, `components/vault/partial-key-recovery-target-bar.tsx`, `components/vault/partial-key-recovery-panel.tsx`, `components/vault/use-partial-key-recovery.ts`, `app/api/recover/history/route.ts`, `scripts/test-pkr-target-normalizer.ts`, `scripts/test-partial-key-recovery-ui.tsx`, `package.json` (`0.1.28`).
- `v0.1.29`: `lib/partial-key-recovery/sample-format.ts`, `lib/partial-key-recovery/index.ts`, `lib/partial-key-recovery/worker.ts`, `lib/partial-key-recovery/worker-log.ts`, `components/vault/partial-key-recovery-activity-log.tsx`, `components/vault/partial-key-recovery-worker-card.tsx`, `scripts/test-pkr-worker-sample-log.tsx`, `package.json` (`0.1.29`), `STATE.md`, `ARCHITECTURE.md`.

## New
- `report/2026-12-24T04-23-59Z-pkr-audit-normalizer-sync-sample-log-report.md` (this report; code modules for `target-normalizer.ts`, `recovery-templates-db.ts`, `app/api/secrets/recovery-templates/[runId]/route.ts`, `template-sync.ts`, `sample-format.ts`, and `partial-key-recovery-sample-row.tsx` already existed from prior steps).

## Literal evidence

### 1. Searches (`PKR_TEMPLATES_KEY` / `history-storage` / `Save template`, `console.*`, Normalizer usages)
```text
$ grep -rnIE "PKR_TEMPLATES_KEY|PKR_SAVE_TEMPLATES_KEY|history-storage|Save template" app components hooks lib store types ; echo EXIT_AFTER_USAGES:$?
lib/partial-key-recovery/history-storage.ts:1:// lib/partial-key-recovery/history-storage.ts — Multi-run localStorage history, opt-in template vault, and furthest-offset merge logic
lib/partial-key-recovery/history-storage.ts:16:export const PKR_SAVE_TEMPLATES_KEY = 'ledgerly:partial-key-recovery:save-templates:v1'
lib/partial-key-recovery/history-storage.ts:17:export const PKR_TEMPLATES_KEY = 'ledgerly:partial-key-recovery:templates:v1'
lib/partial-key-recovery/history-storage.ts:140:  try { storage.removeItem(PKR_TEMPLATES_KEY); storage.removeItem(PKR_SAVE_TEMPLATES_KEY) } catch { /* ignore */ }
lib/partial-key-recovery/history-storage.ts:147:    const parsed: unknown = JSON.parse(storage.getItem(PKR_TEMPLATES_KEY) ?? 'null')
lib/partial-key-recovery/index.ts:138:  PKR_SAVE_TEMPLATES_KEY,
lib/partial-key-recovery/index.ts:139:  PKR_TEMPLATES_KEY,
lib/partial-key-recovery/index.ts:142:} from './history-storage'
lib/partial-key-recovery/template-sync.ts:2:import { clearLegacyLocalTemplates, readLegacyLocalTemplates } from './history-storage'
lib/partial-key-recovery/history-builder.ts:3:import { computeMaskedTemplatePreview, computeShardCheckpoints } from './history-storage'
EXIT_AFTER_USAGES:0

$ grep -rnIE "console\.(log|warn|error|info|debug)" app components hooks lib store types ; echo EXIT_CONSOLE:$?
EXIT_CONSOLE:1

$ grep -rnIE "parseAddrBytes20|selectRecoveryEngine|validateRecoveryTargetFields|canonicalTargetKey|normalizeTargetAddressInput|normalizePublicKeyInput|normalizeTxHashInput|detectAndNormalizePubKeyOrTx" app components lib/partial-key-recovery ; echo EXIT_AFTER_NORM:$?
app/api/recover/history/route.ts:15:  validateRecoveryTargetFields,
app/api/recover/history/route.ts:161:      const targetCheck = validateRecoveryTargetFields(item)
components/vault/partial-key-recovery-target-bar.tsx:33:  const addrCheck = useMemo(() => normalizeTargetAddressInput(targetAddress), [targetAddress])
components/vault/partial-key-recovery-target-bar.tsx:34:  const secondaryCheck = useMemo(() => detectAndNormalizePubKeyOrTx(secondaryRaw), [secondaryRaw])
components/vault/partial-key-recovery-target-bar.tsx:36:  const routing = engineSelection ?? selectRecoveryEngine(contiguousRange, targetPublicKey)
components/vault/partial-key-recovery-target-bar.tsx:94:                const detected = detectAndNormalizePubKeyOrTx(val)
components/vault/use-tx-public-key-resolver.ts:25:    const check = normalizeTxHashInput(customTx ?? targetTxHash)
components/vault/use-partial-key-recovery.ts:72:  const engineSelection = useMemo(() => selectRecoveryEngine(contiguousRange, txRes.targetPublicKey), [contiguousRange, txRes.targetPublicKey])
components/vault/use-partial-key-recovery.ts:89:  const addrCheck = useMemo(() => normalizeTargetAddressInput(targetAddress), [targetAddress])
components/vault/use-partial-key-recovery.ts:90:  const secondaryCheck = useMemo(() => detectAndNormalizePubKeyOrTx(txRes.targetTxHash || txRes.targetPublicKey), [txRes.targetTxHash, txRes.targetPublicKey])
components/vault/use-partial-key-recovery.ts:91:  const pubCheck = useMemo(() => normalizePublicKeyInput(txRes.targetPublicKey), [txRes.targetPublicKey])
lib/partial-key-recovery/batch-affine-math.ts:18:export const parseAddrBytes20 = (addr: string): Uint8Array | null => {
lib/partial-key-recovery/batch-affine-math.ts:19:  const checked = normalizeTargetAddressInput(addr)
lib/partial-key-recovery/engine-selector.ts:55:export const selectRecoveryEngine = (
lib/partial-key-recovery/engine-selector.ts:59:  const hasPubKey = normalizePublicKeyInput(targetPublicKey).kind === 'public-key'
lib/partial-key-recovery/history-builder.ts:39:  const normAddr = normalizeTargetAddressInput(input.targetAddress ?? '')
lib/partial-key-recovery/history-builder.ts:40:  const normPub = normalizePublicKeyInput(input.targetPublicKey ?? '')
lib/partial-key-recovery/history-builder.ts:41:  const normTx = normalizeTxHashInput(input.targetTxHash ?? '')
lib/partial-key-recovery/history-grouping.ts:55:  const addr = canonicalTargetKey(record.targetAddress)
lib/partial-key-recovery/history-grouping.ts:57:  const pub = canonicalTargetKey(record.targetPublicKey)
lib/partial-key-recovery/history-grouping.ts:59:  const tx = canonicalTargetKey(record.targetTxHash)
lib/partial-key-recovery/history-grouping.ts:70:    const k = canonicalTargetKey(w.address)
lib/partial-key-recovery/history-sanitize.ts:111:  const targetAddress = sanitizeNormalizedField(safe.targetAddress, 42, 'address', normalizeTargetAddressInput)
lib/partial-key-recovery/history-sanitize.ts:112:  const targetPublicKey = sanitizeNormalizedField(safe.targetPublicKey, 132, 'public-key', normalizePublicKeyInput)
lib/partial-key-recovery/history-sanitize.ts:113:  const targetTxHash = sanitizeNormalizedField(safe.targetTxHash, 66, 'tx-hash', normalizeTxHashInput)
lib/partial-key-recovery/history-storage.ts:66:  const q = query.trim().toLowerCase(), qNorm = canonicalTargetKey(q), qBare = qNorm ? qNorm.slice(2) : ''
lib/partial-key-recovery/history-storage.ts:71:    const addr = canonicalTargetKey(r.targetAddress), pub = canonicalTargetKey(r.targetPublicKey), tx = canonicalTargetKey(r.targetTxHash)
lib/partial-key-recovery/multi-job-coordinator.ts:77:    const addrRes = normalizeTargetAddressInput(job.targetAddress ?? '')
lib/partial-key-recovery/multi-job-coordinator.ts:78:    const pubRes = normalizePublicKeyInput(job.targetPublicKey ?? '')
lib/partial-key-recovery/pool.ts:74:  const normAddrRes = normalizeTargetAddressInput(targetAddress ?? '')
lib/partial-key-recovery/pool.ts:75:  const normPubRes = normalizePublicKeyInput(targetPublicKey ?? '')
lib/partial-key-recovery/pool.ts:84:  const selection = selectRecoveryEngine(contiguousRange, normTargetPublicKey)
lib/partial-key-recovery/worker-runner.ts:26:  const addrCheck = normalizeTargetAddressInput(targetAddress ?? '')
lib/partial-key-recovery/worker.ts:176:  const addrCheck = normalizeTargetAddressInput(cmd.targetAddress ?? '')
EXIT_AFTER_NORM:0
```

### 2. File Line Counts (`wc -l`) & Checksums (`sha256sum`)
```text
  193 lib/partial-key-recovery/worker-log.ts
   65 lib/partial-key-recovery/sample-format.ts
  195 lib/partial-key-recovery/worker.ts
   96 lib/partial-key-recovery/template-sync.ts
  160 lib/partial-key-recovery/history-storage.ts
   95 lib/db/recovery-templates-db.ts
   96 app/api/secrets/recovery-templates/[runId]/route.ts
  142 components/vault/partial-key-recovery-activity-log.tsx
  131 components/vault/partial-key-recovery-worker-card.tsx
  105 components/vault/partial-key-recovery-sample-row.tsx
  140 components/vault/partial-key-recovery-history-panel.tsx
  121 components/vault/partial-key-recovery-history-row.tsx
  131 components/vault/partial-key-recovery-resume-strip.tsx
EXIT_WC:0

35ad2c03bcaf2074ce3efb207f91213986a5cd34124a7ae0568b1e53f8eed9d0  package.json
ea160c1f34f4cda57db985c7ae665baea5993afabde20e393f88dc8a7b6ee2a1  lib/partial-key-recovery/target-normalizer.ts
0de5ad3b1ecc933553cae5c8442cc77e132b6ecebde92ab5921095ebff3e639a  lib/partial-key-recovery/batch-affine-math.ts
034fc3750c4c50a9c779e0b871e769d0a549b22853dddc2947a2bf810d26793a  lib/partial-key-recovery/engine-selector.ts
bfad3ba452d81dc69d0b8d2b5c8e363388217e3ca9e9c90ba1387017334e9178  lib/partial-key-recovery/worker-runner.ts
e1345d9b5cc2be316aeb178d2a8b198bb8935de84bca07ed824bd12c1ced7662  lib/partial-key-recovery/worker.ts
b46cc5ec0a36e54fc790cb479e16f3b5d12f7f006f4cac3b806083fefb46ce1e  lib/partial-key-recovery/worker-log.ts
c8fe23c3cc2d9594d5c012e05b37d8a5f8a3baa1d2735e4e365f6b5af64a5845  lib/partial-key-recovery/sample-format.ts
e45e921a41773e9348f12c57fdc4deef02fe1bdde09fbdb66d3b65f2ffcc334a  lib/partial-key-recovery/pool.ts
461f45ca3fe3f05a897eb5cd76f63eba37ac74cfd2eee0d372582f51af48db84  lib/partial-key-recovery/history-sanitize.ts
c72332cb7f635b0f01820d033e9f340040befe4f639546c541036ab98256ae59  lib/partial-key-recovery/history-storage.ts
1f64bea138bdd7bd25f60f30442aacef73a99da7d76d794eb4ec5933ad82d610  lib/partial-key-recovery/template-sync.ts
f6caf8ca2ceba140c2035e0b6af69dbe383c4c74fcbf4681fb88150d8f49f30e  lib/partial-key-recovery/index.ts
924e00d46c97d6e43b8768e4d23734b5d972e0cec8104922ac2b4d74a1f6cf66  lib/db/recovery-templates-db.ts
aa745e0c00b0ff8194957f575ad34bc7971f6b04dabebc40c1754b393256e572  app/api/recover/history/route.ts
8be512c8f977f3f8605d108ed19991ad002618623049f94cd22ea9bba3053b56  app/api/secrets/recovery-templates/[runId]/route.ts
2b327409f26a68f8ff787583069a4348781e0bfcd00e14fcec3e78e4eb08ce20  components/vault/partial-key-recovery-target-bar.tsx
704bc5dfcc6321b81fb473adca51e7b6c4cead4c6d6b235f52b6e1b5741a0bc9  components/vault/partial-key-recovery-panel.tsx
986c28f1e1a1e0972ddbb496d700e3f3cac70f8a4ffbec74baafa3b9756a91a4  components/vault/partial-key-recovery-activity-log.tsx
a671b9c21bbb2d21bab7834e928c9cb1cd57ed39f3884f6a81827270339dd0f9  components/vault/partial-key-recovery-worker-card.tsx
3027b110f52798326166fc7e3a4c13a68d5e6a9ae79de55196f048120ac0abdb  components/vault/partial-key-recovery-sample-row.tsx
1067e8c412b07008e592716a2e3232eee097fe87d629aca03c6ac76f240a678c  components/vault/use-partial-key-recovery.ts
2455cfbf373d9aeadbf6bb5ea7b0961dc7992faf48fc0f12ce596dc0c1f63714  scripts/test-pkr-target-normalizer.ts
d9c37c055f8e950d57718bcd650b95ab671f57f4767b2db62232ae132113baed  scripts/test-partial-key-recovery-ui.tsx
72224b073d845fb00b368162e1ecc3b296cfbe48b6ce4c25e056df0a94b91fa6  scripts/test-pkr-worker-sample-log.tsx
EXIT_SHA:0
```

### 3. Test Suites (`401/200` auth, two-client resume, worker sample log, normalizer, UI, history, worker)
```text
$ npx tsx scripts/test-recovery-templates-auth.ts ; echo EXIT_TPL:$?
503 unset SITE_PASSCODE: GET=503, PUT=503, DELETE=503
401 fake Bearer: GET=401, PUT=401, POST=401, DELETE=401
validation: csrf=403, badId=400, badGran=400, badTpl=400
SKIPPED live MongoDB 200 round-trip: MONGODB_URI is not set in this environment
AUTH & VALIDATION CHECKS PASSED
EXIT_TPL:0

$ npx tsx scripts/test-pkr-two-client-resume.ts ; echo EXIT_2C:$?
PASS client A: saved template via /api/secrets/recovery-templates/run-a-1
PASS client B: loaded template from server, blocked active <5m Resume, allowed >=5m Stale Resume
PASS monotonic checkpoint: older local checkpoint never overwrites newer remote
PASS migration: uploaded existing local template once and cleared localStorage keys
PASS failed save: returns false so UI marks run as Not synced
ALL TWO-CLIENT RESUME TESTS PASSED
EXIT_2C:0

$ npx tsx scripts/test-pkr-worker-sample-log.tsx ; echo EXIT_LOG:$?
PASS contiguous: header="Blanks: pos 60–63", fillIn="ffff" (4 chars) -> 0xa10d211fac606a795b650fbe8783e62aba143610 at #65535
PASS scattered: header="Blanks: pos 4, 12, 60–61", fillIn="ffff" (4 chars) -> 0xb5a46144239869f541b6b657aea1ed82837ebec9 at #65535
PASS diffFillInChars: highlights changed positions only
PASS UI: blank positions header, changed char highlights, 4Hz cap, and tap/copy full address verified
PASS memory-only: zero localStorage/sessionStorage/indexedDB/fetch/console in sample log & worker pipeline
ALL WORKER SAMPLE LOG TESTS PASSED
EXIT_LOG:0

$ npx tsx scripts/test-pkr-target-normalizer.ts ; echo EXIT_NORM:$?
PASS address: 0x / no-0x / uppercase / surrounding spaces / empty / invalid
PASS pubkey: compressed 02/03, uncompressed 04, 0x/no-0x, spaces, invalid
PASS tx-hash: 0x/no-0x, uppercase, spaces, invalid
PASS detector/validator/router: distinguishes tx-hash/pubkeys, rejects invalid targets cleanly
PASS worker: invalid targetAddress emits error instead of being silently ignored
PASS grouping & search: mixed 0x/no-0x/case records collapse properly for address, pubkey, and TX hash
ALL PKR TARGET NORMALIZER TESTS PASSED
EXIT_NORM:0

$ npx tsx scripts/test-partial-key-recovery-ui.tsx ; echo EXIT_UI:$?
PASS case 1: Partial Key Recovery appears as a dedicated tab outside Vanity pattern list
PASS case 2: 64-slot grid toggles slots blank/fixed, supports paste, inline hex editor, and >=44px/16px mobile ergonomics
PASS case 3: Warning-colored combination/ETA note renders without blocking Start; target/pubkey/TX fields show detected type or error cleanly
PASS case 4: Core sync, Live Worker Log card drawer, manual Save to Vault, and 15s ephemeral reveal verified
EXIT_UI:0

$ npx tsx scripts/test-partial-key-recovery-history.tsx ; echo EXIT_HIST:$?
PASS case 1: exact per-shard offsets and lowest unfinished nextStartIndex verified
PASS case 2: masked preview and server history payload strip rawTemplate and privateKey
PASS case 3: legacy local template keys read once and cleared completely
PASS case 4: mergeRecoveryHistory preserves furthest valid BigInt offset per shard
PASS case 5: Resume Strip shows server template message and clear action
PASS case 6: grouped panel renders wallet label, short address, Running here, Stale, 5m Resume block, metrics, Not synced, and removes checkbox
PASS case 7: filter tabs, search, and delete work with grouped history
PASS case 8: older local checkpoint skipped when remote updatedAt is newer
ALL PKR HISTORY TESTS PASSED
EXIT_HIST:0

$ npx tsx scripts/test-partial-key-recovery-worker.ts ; echo EXIT_WORKER:$?
PASS case 1: Equivalence test found planted key '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' at index 52719 matching address 0xfcad0b19bb29d4674531d6f115237e16afce377c
PASS case 2: Worker pool successfully coordinated shards, matched target, and invoked secure callbacks
PASS case 3: Byte-granularity equivalence test found planted key at byte index 50089 matching 0xd7a5908f1c2644811843dbde15d714035c4fd8ce
PASS case 4: Non-adjacent scattered blank pattern enumerated 65536 unique keys across 5 shards with zero duplicates and matched 0xd4dbb4bf4aded937794d57020644efac47d1b8d4
PASS case 5: Own-vault multi-match completed all shards and worker log retained zero private keys
PASS case 6: Pollard's Kangaroo solver recovered planted key '0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab57c2' in only 2560 jumps (vs 65,536 linear)
EXIT_WORKER:0
```

### 4. Typecheck, Lint, Build, Dev Server Version & `git diff --stat`
```text
$ npm run typecheck ; echo EXIT_TYPECHECK:$?
> ledgerly@0.1.29 typecheck
> tsc --noEmit
EXIT_TYPECHECK:0

$ npm run lint ; echo EXIT_LINT:$?
> ledgerly@0.1.29 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0

$ npm run build ; echo EXIT_BUILD:$?
> ledgerly@0.1.29 build
> rm -rf .next && NODE_ENV=production tsc --noEmit && NODE_ENV=production SKIP_NEXT_TYPECHECK=1 NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=768" next build --experimental-build-mode compile && NODE_ENV=production SKIP_NEXT_TYPECHECK=1 NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=768" next build --experimental-build-mode generate
   ▲ Next.js 15.5.29
   - Experiments (use with caution):
     ✓ webpackMemoryOptimizations
 ✓ Compiled successfully in 68s
 ✓ Generating static pages (43/43)
EXIT_BUILD:0

$ curl -sS -w "\nHTTP:%{http_code}\n" http://127.0.0.1:3000/api/version ; echo EXIT_VER:$?
{"version":"0.1.29","sha":"dev","buildId":"0.1.29-dev-20261224T042342Z","buildTime":"2026-12-24T04:23:42.520Z"}
HTTP:200
EXIT_VER:0

$ git diff --stat ; echo EXIT_GIT:$?
(git usage text — /app/applet is not initialized as a git repository)
EXIT_GIT:129
```

## Problems
- `MONGODB_URI` is unset in this sandbox environment, so live MongoDB `200` `PUT`/`GET`/`DELETE` persistence round-trips in `scripts/test-recovery-templates-auth.ts` were skipped after verifying `503`/`401`/`403`/`400` auth, CSRF, and validation paths (note: `scripts/test-pkr-two-client-resume.ts` exercises full client A save + client B reload + migration against a local fetch mock).
- Initial `test-pkr-worker-sample-log.tsx` 4Hz check failed on first run because `resetRecoveryLogForRun` initializes `lastEmitMs = -250` (making the first flush at `100ms` allowed before throttling at `200ms`); corrected test assertions and re-verified (`EXIT_LOG:0`).

## Noticed
1. `lib/partial-key-recovery/index.ts` is `241` lines as a barrel file (exposes all sub-module exports).
2. `components/vault/use-partial-key-recovery.ts` remains `306` lines and `app/api/recover/history/route.ts` remains `207` lines (both reduced from prior turns without growing).
3. `/app/applet` lacks `.git`, so `git diff --stat` exits `129` until `git init` is run (per `ROADMAP.md` item 6).

## Next step
- Run `npx tsx scripts/test-recovery-templates-auth.ts` in an environment where `MONGODB_URI` and `MONGODB_DB` are configured to capture live HTTP `200` `recovery_templates` save/read/history-exclusion/delete output.
