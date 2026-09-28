# Performance scripts

Measurement tools behind `docs/performance.md`. Run against a **local production build**
(`npm run build && NODE_ENV=production PORT=3443 node server.js`), never `npm run dev`.

| Script | What it does |
|---|---|
| `search-to-search-profile.js [out.cpuprofile]` | Mobile + CPU x4: non-shallow `/s/tehran/` → `/s/tehran/cardiovascular/` (FROM/TO env) with destination prefetched; prints complete, max long task, TBT; optional CPU profile for `analyze.js`. |
| `back-to-search-timing.js` | Mobile + CPU x4: search → profile → Back; prints routeChangeComplete, first card, max long task, TBT. `BASE=https://localhost:3444` to point at a second (base) build. Run base/new **alternating**, 6+ pairs. |
| `event-parity.js out.json` | Records every Splunk / `/seapi/stat` call during search → profile → Back (x2) **without sending them** (captured and blocked in-page). |
| `parity-compare.js base.json new.json` | Diffs two recordings by phase and event type. Must print `0 differing rows` for any change touching navigation/mount (analytics must never change). |
| `analyze.js profile.cpuprofile [n]` | Self time of a CPU profile by original source (uses `productionBrowserSourceMaps`). |
| `callers.js profile.cpuprofile <fn>` | Call stacks leading to a native function (e.g. `getClientRects`). |

Base build for comparisons: `git worktree add ../patient-base <commit>`, junction `node_modules`,
copy `.env` and `cert/`, build, serve on 3444. Remove the worktree afterwards.

Traps: Playwright `context.route()` disables the HTTP cache (stub `fetch` via `addInitScript`
instead); installing a fake `__REACT_DEVTOOLS_GLOBAL_HOOK__` changes timing and can hide races.
