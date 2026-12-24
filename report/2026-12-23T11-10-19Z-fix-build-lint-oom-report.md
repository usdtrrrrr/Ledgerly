# Fix Build / Lint OOM & Dev Server Recovery — 2026-12-23T11-10-19Z

## What changed
- Diagnosed production build failure (`HTTP 0` on `/__aistudio_internal_control_plane/dev/op/build`) and `eslint .` timeout as container OOM restarts inside the 4 GB / 0-swap environment (where `next-server` dev + tmpfs leave ~1.0–1.4 GB free): Webpack compiled cleanly (`59s`) and stalled/OOM'd when simultaneously spawning child workers for `Collecting page data ...` and `Generating static pages (0/43)`.
- Split `package.json` `"build"` into sequential typecheck (`tsc --noEmit`), `--experimental-build-mode compile` (exits and frees webpack heap), and `--experimental-build-mode generate` with `NODE_OPTIONS="--max-old-space-size=768"` and `NEXT_TELEMETRY_DISABLED=1`.
- Partitioned `package.json` `"lint"` into sequential per-folder ESLint invocations (`app ...`, `components`, `lib`, `scripts`) with `--max-old-space-size=768` and ignored `report/**` and `docs/**` in `eslint.config.mjs`.
- Bumped `package.json` `"version"` to `"0.1.26"` per `RULES.md §10` and restarted the dev server cleanly.

## Reused
- `package.json`
- `eslint.config.mjs`
- `next.config.ts` (`webpackMemoryOptimizations: true`, `cpus: 1`)

## Changed
- `package.json` (`0.1.26`)
- `eslint.config.mjs`

## New
- `report/2026-12-23T11-10-19Z-fix-build-lint-oom-report.md`

## Literal evidence
### `npm run typecheck; echo "EXIT_TYPECHECK:$?"`
```
> ledgerly@0.1.26 typecheck
> tsc --noEmit
EXIT_TYPECHECK:0
```

### `npm run lint; echo "EXIT_LINT:$?"`
```
> ledgerly@0.1.26 lint
> NODE_OPTIONS="--max-old-space-size=768" eslint app middleware.ts next.config.ts eslint.config.mjs store hooks types && NODE_OPTIONS="--max-old-space-size=768" eslint components && NODE_OPTIONS="--max-old-space-size=768" eslint lib && NODE_OPTIONS="--max-old-space-size=768" eslint scripts
EXIT_LINT:0
```

### `npm run build; echo "EXIT_BUILD:$?"`
```
✓ Compiled successfully in 59s
...
✓ Generating static pages (43/43)
+ First Load JS shared by all                 103 kB
ƒ Middleware                                 73.9 kB
EXIT_BUILD:0
```

### Dev server live check after `restart_dev_server`
```
{"ok":true,"status":"ok","timestamp":"2026-12-23T11:08:18.486Z"} HTTP:200
{"version":"0.1.26","sha":"dev","buildId":"0.1.26-dev-20261223T110801Z","buildTime":"2026-12-23T11:08:01.175Z"} HTTP:200
```

### SHA-256 checksums
```
a09f5f1d9c2a696055af8d0b8674fc12c99dc6025b86328ffb04cba0af5d0b51  package.json
cf7710335926054080ea88d69ebca1e6fea2329475419a88e4aeb740a2c1a111  eslint.config.mjs
```

## Problems
- `--experimental-build-mode` is marked experimental by Next.js 15.5.29; monitor on any future Next.js major upgrade.
- No git repository in `/app/applet` (`git diff --stat` exits `129`).

## Noticed
- Root `tsconfig.json` and `next.config.ts` still disable Next's internal `eslint`/`tsc` pass during `next build` (`ignoreDuringBuilds: true`, `ignoreBuildErrors: true`) to keep build RAM low; `"build"` runs `tsc --noEmit` upfront as a separate pass.

## Next step
- Trigger deployment build via the control plane to confirm HTTP 200 build completion with the two-phase script.
