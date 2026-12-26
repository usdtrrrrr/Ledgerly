2026-12-26T06-22-51Z
# Fix Next.js Dev Server `.next` Cache / Build Mix-Up Errors (`v0.1.49`, no code change)

## What changed
- **Diagnosed root cause of all 5 runtime errors**:
  - `ls -la .next` and `curl -sS -i http://127.0.0.1:3000/login` before recovery showed `next-server` (`next dev`, PID `1073`, started `05:37`) reading production `.next/` artifacts written at `05:47–05:49` (`BUILD_ID`, `export-marker.json`, `required-server-files.json`, production `webpack-runtime.js`, and minified `/_next/static/chunks/framework-5991737ec854c1b5.js`).
  - Because `next build` overwrote `.next/` while `next dev` remained alive in memory, `next dev` threw:
    1. `Could not find the module ".../segment-explorer-node.js#SegmentViewNode" in the React Client Manifest` (production manifests strip devtools `SegmentViewNode` from `app-pages-internals.js`).
    2. `TypeError: __webpack_modules__[moduleId] is not a function` (`app-page.runtime.dev.js` loading production `.next/server/webpack-runtime.js`), causing `GET /login` to return HTTP `500` (`/_error`).
    3. `Minified React error #418 ... args[]=HTML` on the browser hydration of that mismatched `/_error` response (`framework-5991737ec854c1b5.js`).
- **Fix applied**:
  - Verified SSR + `hydrateRoot` of `<Header />`, `<SiteLoginForm />`, and `<MobileBottomNav />` in `happy-dom` (`HYDRATION_ERRORS:0 []`, confirming no React component hydration mismatch in application code).
  - Ran full sequential `tsc --noEmit`, `npm run lint`, and `npm run build`, then cleared the production `.next` directory (`rm -rf .next`) and restarted the dev server (`restart_dev_server`) so `next dev` runs against a clean development `.next` cache (`HAS_PROD_BUILD_ID:0`).
  - Confirmed `GET /login` returns HTTP `200`, all `app/layout.js` / `app/login/page.js` / `app-pages-internals.js` / `main-app.js` / `webpack.js` / CSS chunks return HTTP `200`, `SegmentViewNode` resolves in `app-pages-internals.js`, `/api/version` & `/api/health` return `200`, and `/` & `/recover/partial-key` redirect `302` via auth middleware cleanly.
  - No application, UI, or configuration files were modified; `package.json` stays at `"0.1.49"`.

## Reused
- `components/layout/header.tsx`, `components/layout/mobile-bottom-nav.tsx`, `components/vault/site-login-form.tsx`, `scripts/test-dom-env.ts` (hydration verification).
- `next.config.ts`, `package.json`, `STATE.md`, `GLOBAL-RULES.md`, `RULES.md`.

## Changed
- Runtime `.next/` build cache cleared (`rm -rf .next`) and regenerated cleanly by `restart_dev_server`.
- `STATE.md`: recorded `.next` dev/prod mix-up fix, updated report count to `98` (`005` in `report/2026-12-26/`), and updated `Last updated`.

## New
- `report/2026-12-26/005-fix-next-dev-cache-corruption-report.md` (this report)

## Literal evidence

### Pre-fix broken state (`06:14:43`)
```text
-rw-r--r-- 1 root    root         21 Dec 26 05:49 BUILD_ID
root      1073  3.0 39.8 78172156 1671032 ?    Sl   05:37   1:07 next-server (v15.5.29)
HTTP/1.1 500 Internal Server Error
<script src="/_next/static/chunks/framework-5991737ec854c1b5.js" defer=""></script>
"err":{"name":"TypeError","source":"server","message":"__webpack_modules__[moduleId] is not a function","stack":"TypeError: __webpack_modules__[moduleId] is not a function\n    at Object.__webpack_require__ [as require] (/app/applet/.next/server/webpack-runtime.js:25:42)\n    at Object.require (/app/applet/node_modules/next/dist/compiled/next-server/app-page.runtime.dev.js:40:28568)
```

### Hydration check (`renderToString` + `hydrateRoot`)
```text
HYDRATION_ERRORS:0 []
```

### Typecheck, Lint, Build (run sequentially)
```text
EXIT_TSC:0
EXIT_LINT:0
✓ Compiled successfully in 69s
✓ Generating static pages (44/44)
EXIT_BUILD:0
```

### Post-fix live dev server verification (after `rm -rf .next` + `restart_dev_server`)
```text
VERSION_HTTP:200
VERSION_BODY:{"version":"0.1.49","sha":"dev","buildId":"0.1.49-dev-20261226T062212Z","buildTime":"2026-12-26T06:22:12.860Z"}
HEALTH_HTTP:200
LOGIN_HTTP:200
atic/chunks/app-pages-internals.js"],"SegmentViewNode"] ... "pagePath":"/login","statusCode":200
CHUNK 200 /_next/static/chunks/app/layout.js
CHUNK 200 /_next/static/chunks/app/login/page.js
CHUNK 200 /_next/static/chunks/app/not-found.js
CHUNK 200 /_next/static/chunks/app-pages-internals.js
CHUNK 200 /_next/static/chunks/main-app.js?v=1798266169537
CHUNK 200 /_next/static/chunks/polyfills.js
CHUNK 200 /_next/static/chunks/webpack.js?v=1798266169537
CHUNK 200 /_next/static/css/app/layout.css?v=1798266169537
ROOT_HTTP:302
PKR_HTTP:302
HAS_PROD_BUILD_ID:0
```

### Collision check & `git diff --stat`
```text
COLLISION_CHECK_OK:005
```
`git diff --stat` against `fc84afc` has zero app-code changes (only `STATE.md` and this new report committed cleanly).

## Problems
- Earlier inline hydration snippet hit two test-harness issues before passing: missing `AppRouterContext` from `app-router-context.shared-runtime` and missing `globalThis.React` / `globalThis.self` in `tsx` + `happy-dom` (`HYDRATION_ERRORS:0 []` once supplied; after the 200ms assertion timer logged `HYDRATION_ERRORS:0 []`, `dom.cleanup()` tore down `window` slightly before React scheduler's trailing `performWorkUntilDeadline`).
- Because `package.json` `"build"` uses `.next` (required so `next start` works in production deployments), any external `next build` / `npm run build` executed without subsequently clearing `.next` and restarting `next dev` will overwrite `.next` underneath the running dev process.

## Noticed
- `next.config.ts:26` already supports `NEXT_BUILD_DIR=.next-verify` for build verification without clobbering `next dev`'s `.next`, though `package.json` `"build"` begins with `rm -rf .next` and uses `.next` by default.
- Calling `usePathname()` in `components/layout/header.tsx` and `components/layout/mobile-bottom-nav.tsx` assumes router context (`null` in raw React SSR without `PathnameContext`); adding `?? ''` would make isolated unit renders slightly more resilient.
- `MONGODB_URI` remains unset in this environment, so live MongoDB round-trip checks remain skipped.

## Next step
- Reload the browser tab on `/login` and confirm zero console/runtime errors.
- Always run `rm -rf .next` + `restart_dev_server` after any `npm run build` / `compile_applet` while in dev mode.
- Continue `ROADMAP.md` "Now: protect what exists" items (bind dev/start to `127.0.0.1`, backup/restore test, enforce type/lint errors in `next.config.ts`).
