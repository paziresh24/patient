# Performance scripts

Measurement tools behind `docs/performance.md`. Run against a **local production build**
(`npm run build && NODE_ENV=production PORT=3443 node server.js`), never `npm run dev`.

| Script | What it does |
|---|---|
| `search-to-search-profile.js [out.cpuprofile]` | Mobile + CPU x4: non-shallow `/s/tehran/` → `/s/tehran/cardiovascular/` (FROM/TO env) with destination prefetched; prints complete, max long task, TBT; optional CPU profile for `analyze.js`. |
| `back-to-search-timing.js` | Mobile + CPU x4: search → profile → Back; prints routeChangeComplete, first card, max long task, TBT. `BASE=https://localhost:3444` to point at a second (base) build. Run base/new **alternating**, 6+ pairs. |
| `search-to-profile-booking.js` | Mobile + CPU x4 + 150ms latency, CORS off: stop on a search card (DWELL), tap, time until the profile's booking card is revealed; prints booking/header ms, Saman requests after the tap, long tasks. `DIAG=1` waterfall, `PROFILE=out.cpuprofile`, `DOCTOR=<slug part>` to pin the doctor, `NO_YANDEX=1`. Alternate base/new. |
| `event-parity.js out.json` | Records every Splunk / `/seapi/stat` call during search → profile → Back (x2) **without sending them** (captured and blocked in-page). |
| `parity-compare.js base.json new.json` | Diffs two recordings by phase and event type. Must print `0 differing rows` for any change touching navigation/mount (analytics must never change). |
| `search-to-search-visible.js` | Mobile + CPU x4: what the user SEES after a non-shallow search → search (skeleton, first card, all cards, TBT). `routeChangeComplete` is not a valid "content visible" marker. `NOSEC=1` launches Chrome with `--disable-web-security` so the APIs answer from `localhost:<port>` (otherwise the failing `baseInfo` query retries and adds renders). |
| `event-parity-search.js out.json` | Like `event-parity.js` but for search state changes: load, search → category, shallow filter, page 2, profile, Back. Compare two recordings with `parity-compare.js`. |
| `home-to-search-cls.js` | Mobile (393px, `WIDTH=`): CLS of a client navigation `FROM` (default `/`) → `TO` (default `/s/tehran/cardiovascular/`), with every layout-shift source (element path, previous/current rect, clipped to the viewport: `0+0` = off-screen). `TRACK='<sel>,<sel>'` prints those elements' rect per frame; `CPU=4`, `RUNS=`. Launches Chrome with `--disable-web-security`. |
| `event-parity-home.js out.json` | Like `event-parity-search.js` but entering search from home: home → search, shallow filter, other category, home → another search, profile, Back. |
| `inclusive.js profile.cpuprofile [n] [regex]` | Inclusive (top-down) time per original function of a CPU profile, via production source maps. |
| `analyze.js profile.cpuprofile [n]` | Self time of a CPU profile by original source (uses `productionBrowserSourceMaps`). |
| `callers.js profile.cpuprofile <fn>` | Call stacks leading to a native function (e.g. `getClientRects`). |

Base build for comparisons: `git worktree add ../patient-base <commit>`, junction `node_modules`,
copy `.env` and `cert/`, build, serve on 3444. Remove the worktree afterwards.

Traps: Playwright `context.route()` disables the HTTP cache (stub `fetch` via `addInitScript`
instead); installing a fake `__REACT_DEVTOOLS_GLOBAL_HOOK__` changes timing and can hide races.
