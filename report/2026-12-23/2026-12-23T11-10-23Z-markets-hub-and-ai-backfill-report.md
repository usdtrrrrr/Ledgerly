# Markets Hub, Macro Correlations & Redacted AI Explain (Written After the Fact) — 2026-12-23T11-10-23Z

> **Label:** Written after the fact from current codebase verification on `2026-12-23T11-10-23Z` (`v0.1.26`). Old pre-existing timestamps or outputs were not reconstructed.

## What changed
- Verified presence of the Markets Hub (`app/markets/page.tsx`, `app/markets/[symbol]/page.tsx`, 14 components under `components/markets/`) supporting 20 USDT spot pairs (`Binance` + `CoinGecko` fallback), candlestick charts (`lightweight-charts`), backtesting (`lib/indicators.ts`, `lib/markets-data.ts`), FRED macro series correlation (`lib/macro-data.ts`, `app/api/market/macro/route.ts`), URL-synced market state (`lib/url-state/markets-url.ts`), and redacted server-side Gemini explanation (`lib/ai-redactor.ts`, `app/api/ai/route.ts`).

## Reused
- `app/api/market/route.ts`, `app/api/market/klines/route.ts`, `app/api/market/macro/route.ts`, `app/api/ai/route.ts`

## Changed
- None (written after the fact; no code or version changes made).

## New
- `report/2026-12-23T11-10-23Z-markets-hub-and-ai-backfill-report.md`

## Literal evidence
### Verified files
```
app/markets/page.tsx
app/markets/[symbol]/page.tsx
components/markets/ (14 files)
lib/indicators.ts
lib/macro-data.ts
lib/market-proxy.ts
lib/ai-redactor.ts
```

### Fresh `npm run typecheck`, `npm run lint`, `npm run build`
```
EXIT_TYPECHECK:0
EXIT_LINT:0
✓ Generating static pages (43/43)
EXIT_BUILD:0
```

## Problems
- Partially dependent on external env keys for full live data (`FRED_API_KEY` for live macro series, `GEMINI_API_KEY` for live `/api/ai` responses, optional `COINGECKO_API_KEY`).

## Noticed
- Market overview & macro data use deterministic/descriptive fallbacks (`not financial advice`, `RULES.md §1`) and all `/api/market*` + `/api/ai` handlers now enforce `authenticateSecretRoute`.

## Next step
- Test live `/api/market/macro` and `/api/ai` with configured `FRED_API_KEY` / `GEMINI_API_KEY` in deployment.
