# Report Filename Normalization — 2026-12-23T11-10-12Z

## What changed
- Normalized all 11 non-matching filenames in `report/` to `YYYY-MM-DDTHH-MM-SSZ-<name>-report.md` using `mv -n` (no overwrites, no double `-report`, file contents untouched).
- Verified `0` remaining files without a timestamp, `0` non-matching filenames, and `0` references to old report filenames in docs or scripts outside `report/`.
- Applied no code changes and no version bump per instructions (`RULES.md §10` exemption).

## Reused
- `report/` directory

## Changed
- Renamed 11 files in `report/` (contents byte-for-byte identical):
  - `report/20261129T043722Z-sync-identity.md` -> `report/2026-11-29T04-37-22Z-sync-identity-report.md`
  - `report/20261129T044017Z-sync-identity-test.md` -> `report/2026-11-29T04-40-17Z-sync-identity-test-report.md`
  - `report/20261129T044444Z-sync-preflight.md` -> `report/2026-11-29T04-44-44Z-sync-preflight-report.md`
  - `report/20261129T045317Z-sync-identity-docs.md` -> `report/2026-11-29T04-53-17Z-sync-identity-docs-report.md`
  - `report/20261129T051026Z-sync-identity-heal.md` -> `report/2026-11-29T05-10-26Z-sync-identity-heal-report.md`
  - `report/20261129T051655Z-remove-actions.md` -> `report/2026-11-29T05-16-55Z-remove-actions-report.md`
  - `report/20261202T061342Z-remove-sync-actions.md` -> `report/2026-12-02T06-13-42Z-remove-sync-actions-report.md`
  - `report/20261202T150638Z-sheets-background-loads.md` -> `report/2026-12-02T15-06-38Z-sheets-background-loads-report.md`
  - `report/20261202T150638Z-vanity-quick-select.md` -> `report/2026-12-02T15-06-38Z-vanity-quick-select-report.md`
  - `report/20261203T004629Z-sheets-latest-date.md` -> `report/2026-12-03T00-46-29Z-sheets-latest-date-report.md`
  - `report/20261203T013758Z-sheets-index-failure.md` -> `report/2026-12-03T01-37-58Z-sheets-index-failure-report.md`

## New
- `report/2026-12-23T11-10-12Z-report-filename-normalize-report.md`

## Literal evidence
### Matching SHA-256 digests before/after rename
```
689a02b52317bd4a1b0e1a207f3f3e75c521fe2f48f0bc6f8bb7336574614027  2026-11-29T04-37-22Z-sync-identity-report.md
60fa0396? / 60fa6396a1c960860572be510af691e7497980b8c5e645bda5ae0babcf2b804d  2026-11-29T04-40-17Z-sync-identity-test-report.md
7a0434a415f3ad0ad92dd2ec1a158b2573dd036e464d65232b2a659c0004a946  2026-11-29T04-44-44Z-sync-preflight-report.md
505900092902908d11c387ef533e055c55c66ad7f4971b74fd4eab2bb1a8465c  2026-11-29T04-53-17Z-sync-identity-docs-report.md
cd5d38c5434b3752d043fc07b4744783477d24e774fd9169db28d6a6b30ecc7d  2026-11-29T05-10-26Z-sync-identity-heal-report.md
4c8bd5943bc85842ea0df38f3711e7f7e6756562fac7da0d353847c0560ce9f6  2026-11-29T05-16-55Z-remove-actions-report.md
a3a70f4897749bb721ce88c31fa0a1b8cb88691ea2876f3d7e977bc808f68e70  2026-12-02T06-13-42Z-remove-sync-actions-report.md
97be57fa8e5868259318ceab3082702069d8abd8881e413102da1f2b6f6c48ce  2026-12-02T15-06-38Z-sheets-background-loads-report.md
95ed99ebe3d00369fd55e64a9331a0133e7ba3161933679be91dd690b30b6649  2026-12-02T15-06-38Z-vanity-quick-select-report.md
0f18f76cd0f605faca84dbaf994dd8210f6d25c506191def3f05710905c7496c  2026-12-03T00-46-29Z-sheets-latest-date-report.md
fba2118e7a2b447801a336c8d6e2bf2dd2fd69621507f3b294d511517f03164c  2026-12-03T01-37-58Z-sheets-index-failure-report.md
```

### Reference search outside `report/` & directory listing verification
- `ls -1 report/` confirms all 58 pre-existing files now match `^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}Z-.*-report\.md$` (`0` files without a timestamp).
- Cross-repo grep for old report names outside `report/` returned 0 matches (`REF_SEARCH_EXIT:1`).

## Problems
- Prior 2026-12-19 duplicate-topic reports (`2026-12-19T00-15-03Z-kangaroo-accelerated-recovery-report.md` and `2026-12-19T00-25-45Z-kangaroo-accelerated-recovery-report.md`) have different timestamps and were left untouched.

## Noticed
- `report/2026-12-22T07-33-06Z-fail-closed-auth-report.md` is 5 bytes on disk from an earlier session; kept untouched per never-overwrite rule.

## Next step
- Keep all future report filenames strictly matching `YYYY-MM-DDTHH-MM-SSZ-<name>-report.md`.
