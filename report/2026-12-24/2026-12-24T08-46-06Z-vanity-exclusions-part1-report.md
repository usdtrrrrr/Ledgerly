# Vanity Pattern Exclusion Engine (Part 1) Report

Generated: `2026-12-24T08-46-06Z`
App version: `0.1.33` -> `0.1.35` (`package.json`)

## What changed
- Implemented Part 1 of `ROADMAP.md` item 15 as a pure, standalone module `lib/vanity-exclusions.ts` (178 lines, zero imports from `store/`, `components/`, or `app/`, zero `any`, zero `@ts-ignore`, zero `as` casts).
- Did **not** modify `components/vault/vanity-panel.tsx`.
- Defined typed exclusion rules:
  - `VanityExclusionRuleKind`: `'prefix' | 'suffix' | 'contains'`
  - `VanityExclusionRule`: `{ id?, kind, value, disabled? }`
  - `VanityExclusionConfig`: `{ rules?, maxRepeat? }` (max `500` rules reusing `MAX_VANITY_PATTERNS`; `maxRepeat` integer `1..40`).
- Exported:
  - `validateVanityExclusions(config?)` — normalizes hex via `normalizeAddressBody` + `.toLowerCase()`, validates strictly via `validateStrictHexInput`, deduplicates identical `(kind, value)` pairs, skips `disabled` rules, rejects invalid kinds/empty/non-hex/>40/>500 rules/invalid `maxRepeat`, and never echoes raw invalid input (seed phrase, 64-hex key, or WIF-like string) in error messages.
  - `compileVanityExclusions(config?)` — throws sanitized error on invalid config; returns singleton `EMPTY_COMPILED_EXCLUSIONS` (`active: false`) when no active rules or `maxRepeat` are configured.
  - `isAddressExcluded(addressOrBody, compiled)` — fast-paths immediately (`if (!compiled.active) return false`) before any string trimming/lowercasing.
- Added focused unit test `scripts/test-vanity-exclusions.ts` (158 lines).

## Reused
- `lib/vanity-positions` (`normalizeAddressBody`)
- `lib/vanity-hex-words` (`validateStrictHexInput`)
- `lib/vanity-rules` (`MAX_VANITY_PATTERNS = 500`)

## Changed
- `package.json`: bumped version `0.1.33` -> `0.1.35`.
- `ARCHITECTURE.md`: documented `lib/vanity-exclusions.ts` in root `lib/` modules and updated version to `0.1.35`.

## New
- `lib/vanity-exclusions.ts` (178 lines)
- `scripts/test-vanity-exclusions.ts` (158 lines)

## Literal evidence
```text
PASS validation: normalization, dedupe, 500 cap, maxRepeat bounds, invalid kind & no-leak errors
PASS matching: prefix, suffix, contains, case-insensitive maxRepeat, disabled rules, empty input
PASS fast-path: inactive configs share empty matcher and return false immediately
ALL VANITY EXCLUSION TESTS PASSED
EXIT_EXCL:0

EXIT_TYPECHECK:0
EXIT_BOUNDARY:1   (0 matches for store/components/app imports, any, @ts-ignore, @ts-expect-error, or `as Type` casts in lib/vanity-exclusions.ts)
```

Line counts & SHA-256 checksums:
```text
  178 lib/vanity-exclusions.ts
  158 scripts/test-vanity-exclusions.ts
   54 package.json
d1233bac61a01c33825b9ace8ef6cffb948da27349283dede71785f074e43fcb  lib/vanity-exclusions.ts
2fcc99e32ba74433e61b38647cfeff181bd033b41a63f36718c482d94fe1338a  scripts/test-vanity-exclusions.ts
2078b68b1b393fd0c6e024380044949376298f7b4ddb32478bbe84fd27ae29fc  package.json
```

`lint_applet`:
```text
Linting completed successfully
$ NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
```

`git diff --stat`:
```text
warning: Not a git repository. Use --no-index to compare two paths outside a working tree
EXIT_GIT:129
```

## Problems
- `/app/applet` is not a git repository (`git diff --stat` exits `129`).
- `compile_applet` previously triggered a sandbox reset before returning; build verification is not claimed until a direct build exits `0` without resetting.

## Noticed
1. `lib/vanity-hex-words.ts` echoes invalid characters inside `validateStrictHexInput`'s error string; callers accepting user-pasted text should avoid surfacing raw input verbatim to prevent accidental seed/WIF exposure (handled in `lib/vanity-exclusions.ts`).
2. `lib/vanity-exclusions.ts` currently matches hex strings only (matching EVM address bodies); Base58 exclusion support can be added later as an explicit encoding mode if needed.
3. `components/vault/vanity-panel.tsx` remains over the 200-line cap (273 code lines) and was intentionally left untouched.

## Next step
- Part 2 of `ROADMAP.md` item 15: wire `compileVanityExclusions` / `isAddressExcluded` into the Vanity worker pipeline (with digest fast-path when active) and build a compact exclusion-rules UI component (80–150 lines) mounted without growing `vanity-panel.tsx`.
