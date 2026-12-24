# DLP Algorithm Lab & secp256k1 Complexity Matrix (Written After the Fact) — 2026-12-23T11-10-20Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-20Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of the toy-curve Discrete Logarithm Problem (DLP) Algorithm Lab and secp256k1 complexity comparison matrix integrated into `/recover` (`app/recover/page.tsx`): finite-field toy-curve arithmetic (`lib/dlp-lab/toy-curve.ts`) and live algorithm race across Linear, BSGS, Pollard's Kangaroo, Pollard's Rho, and Pohlig-Hellman (`lib/dlp-lab/algorithms.ts`), plus UI panels `components/vault/dlp-algorithm-lab.tsx` and `components/vault/dlp-secp256k1-matrix.tsx`.

## Reused
- `app/recover/page.tsx`

## Changed
- None (written after the fact; no code or version changes made).

## New
- Documented existing modules (`written after the fact`):
  - `lib/dlp-lab/toy-curve.ts`
  - `lib/dlp-lab/algorithms.ts`
  - `components/vault/dlp-algorithm-lab.tsx`
  - `components/vault/dlp-secp256k1-matrix.tsx`
- `report/2026-12-23T11-10-20Z-dlp-algorithm-lab-backfill-report.md`

## Literal evidence
### Current file verification
```
app/recover/page.tsx
components/vault/dlp-algorithm-lab.tsx
components/vault/dlp-secp256k1-matrix.tsx
lib/dlp-lab/algorithms.ts
lib/dlp-lab/toy-curve.ts
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- `lib/dlp-lab/algorithms.ts` is 242 code lines (274 total), exceeding `RULES.md §3` 200-line limit (`STATE.md`).

## Noticed
- All 5 toy-curve race algorithms live in one module (`algorithms.ts`), which could be split per solver if extended later.

## Next step
- Keep toy-curve race separate from real secp256k1 key recovery workers.
