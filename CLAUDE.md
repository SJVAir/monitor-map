# CLAUDE.md

Guidance for agents working in this repository.

## What this is

`@sjvair/monitor-map` is SJVAir's public air quality map: a **Svelte 5 + Vite** app built on
**`@sjvair/map-sdk`** (the map library, which drives `@maptiler/sdk`) and **`@sjvair/sdk`** (the API
client). One codebase ships two ways:

- **The widget on sjvair.com.** `npm run build` makes ES modules that a Django template loads into
  `<div id="SJVAirMonitorMap">`. **sjvair.com builds this repo's `main`, unpinned, on each deploy.**
- **The npm library,** built from `src/lib/` by `npm run build:lib`. The Capacitor mobile app uses it.

General map features belong in map-sdk, and API features in `@sjvair/sdk`. Report a gap there. Don't
work around it here with CSS overrides or their internals.

## Rules

- **Treat `main` as production.** Work on a branch, and merge only through a GitHub PR with the user's
  explicit yes for that PR. A docs-only change needs no PR: commit it on `main` and push (the user,
  2026-12-29).
- **Never publish without the user's explicit yes for that specific release.** Creating a GitHub
  release, running `npm publish` and starting `release-package.yml` by hand all publish to npm. One
  yes never carries over to the next release, even later in the same session or as the natural next
  step of a task. Stop, ask, and wait.
- **No PR just for a version bump.** The bump goes in the PR that carries the work.
- **Never hardcode, print or commit a key.**
- **Don't break existing hosts.** sjvair.com and the mobile app use the package entries below.
- **No flakes** (the user, 2026-12-16: "if there was an error, fix the error"). A test that fails only
  under load or only sometimes has a real cause: find it and fix it. Don't rerun, retry or defer it.
  Raise a time limit only when the work is measured to need it; a limit that hides a hang is not a
  fix. This includes CI reruns (`gh run rerun --failed`).
- **Check before designing** (the user, 2026-12-17). Before proposing any option, read the code it
  touches in every repo involved (other repos read-only) and say what you checked. Before stating
  what exists, read it.
- **Don't design around breaking another SJVAir repo** (the user, 2026-12-17). The user owns them all
  and updates and releases them together. A new message key, option or changed signature is fine:
  put things where they belong (map-sdk names its own presets' labels), list the change in the
  release notes, and tell the coordinator, so the other repo adopts it in its own session.

## Deferred work and notes

- **`DEFERRED.md`** holds everything deferred or ruled out here. When something is deferred, in a spec,
  a review or the code, add it in the same change, with why and what should trigger revisiting it.
  Entries leave only by being done, or dropped by the user. Search it for due triggers before
  starting work.
- **`docs/working-notes.md`** has the testing, WebKit, phone and popup lessons that aren't clear from
  the code. Read the part that covers what you're changing.
- **`README.md`** is for hosts: installing, keys, routes, and the `USER` object. Update it when what a
  host sees changes.
- **`docs/superpowers/`** holds past specs and plans. They're records, not current guidance.

## Commands

```bash
npm run dev          # Development server
npm run check        # Type-check Svelte components
npm run lint         # Prettier check + ESLint
npm run format       # Auto-format with Prettier
npm test             # Vitest, all three projects
npx vitest run --project browser tests/browser/<file>   # One spec file
npm run test:bundle  # build:lib, then check the light entries keep the map engine off the eager path
npm run build        # Widget build (ES modules; no index.html, since Django embeds it)
npm run build:lib    # Library build (svelte-package into dist/lib)
npm run map-sdk:pack # Optional: pack ../map-sdk into vendor/ to try an unreleased map-sdk
```

- **`npm run dev` needs a local sjvair.com on `http://localhost:8000`** (`src/main.ts`), and
  `VITE_MAPTILER_KEY` and `VITE_NREL_KEY` in `.env`. A production build calls the page's own origin.
- **`map-sdk:pack` prints a tarball path to `npm install`.** Never commit that change.
- **CI (`ci.yml`) runs on PRs into `main`.** The `check` job runs `check`, `lint`, `test` and
  `test:bundle`. The `webkit` job runs the browser specs again in Safari's engine.

### Tests

Specs live in top-level `tests/`, so they never ship in the package. `vitest.config.ts` has three
projects:

| Project   | Specs                | Runs in                                                                                               |
| --------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `server`  | the rest of `tests/` | Node. Rune modules compile in server mode, so `$effect`s don't run.                                   |
| `client`  | `tests/client/`      | Node, compiled for the browser: `$effect`s run, but there's no DOM. For rune modules, not components. |
| `browser` | `tests/browser/`     | Real Chromium through Playwright, for components.                                                     |

In `client`, Svelte is inlined: after `vi.resetModules()`, take `flushSync` from a fresh
`await import("svelte")`.

## Architecture

### Entry, routing and keys

- `src/main.ts` mounts `App.svelte`, which calls
  `configureMonitorMap({ maptilerKey, nrelKey, savedSettings: true })` with the `VITE_` keys, then
  `provideMonitorMapRouter(...)` with `basePath: ""`.
- The library never reads `import.meta.env`. Keys come only from `configureMonitorMap`
  (`src/lib/config.svelte.ts`; `monitorMapConfig()` throws before it is called).
- `src/router.ts` creates the sv-router instance. `src/lib/routes.ts` is the eager `monitorMapRoutes`:
  layout `MonitorMapLayout`, `/` is `MainMapView`, `/monitor/:id` a lazy `MonitorDetailPanel`.
  `src/lib/lazy-routes.ts` is the on-demand variant.
- **Who is logged in:** the host owns `globalThis.USER`, and the map only reads its
  `is_authenticated`, `api_token` and, with saving on, `id` (`src/lib/user.svelte.ts`). A host that
  changes it while the map is showing calls `monitorMapUserChanged()`.

### Map and data

- `MonitorMapLayout` builds one map per mount with `createLiveMap()`
  (`src/lib/map/live-map.svelte.ts`) and renders it in `MapShell` (`src/lib/map/MapShell.svelte`).
- `MapShell` owns the load screen, the panel (a third of the width on desktop, the bottom half on
  phones), map-sdk's `MapView` with its toolbar and overlay slots, and `routerEscapeHatch`, which turns
  links outside the map's routes into full page loads. `escapesMap` (`src/lib/map/escape-hatch.ts`)
  decides which: a link with a `target` or `download`, a click with a modifier key and a `tel:` link
  are left to the browser.
- **Features are map-sdk plugins,** not hand-managed layers.
- **Stores:** `src/lib/stores.svelte.ts` creates the app-wide data stores once (monitors, HMS smoke
  and fire, methane plumes, collocation sites, weather stations, spray notices). It imports only
  `@sjvair/map-sdk/stores`, so `/core` can reach it without the map engine. `monitorsManager`
  (`src/lib/monitors/monitors.svelte.ts`) is a thin wrapper over the monitors store. The weather
  stations store loads on the first turn-on of the layer and polls only while the row is on
  (`pollWhenWanted`); the layout also pauses it on destroy. The spray notices and methane plumes
  stores do the same. `initWhenWanted` and `pollWhenWanted` live in
  `src/lib/map/init-when-wanted.svelte.ts`.
- **Draw order:** `src/lib/options/plugin-order.ts` holds `DRAW_ORDER` (bottom to top: `wind`,
  `hms-smoke`, `methane-plumes`, `hms-fire`, `spray-notices`, `collocation-sites`,
  `monitors`, `weather-stations`,
  `ev-l2`, `ev-l3`) and `wantedPlugins`, which says what the options want.
- **`syncPlugins`** (`src/lib/map/sync-plugins.svelte.ts`) adds and removes plugins in that order.
  `MonitorMapLayout` calls it four times: monitors, spray notices and EV (both levels), each rebuilt
  when its own Marker Clusters key (`clustered:monitors`, `clustered:sprayNotices`, `clustered:ev`)
  changes, and the rest (including weather stations), which aren't.

### Options and toolbar

- **State** is one flat record, `mapOptions` (`src/lib/options/option-values.svelte.ts`). Plugins and
  `filteredMonitors` (`src/lib/monitors/filtered-source.svelte.ts`) read it.
- **The pollutant isn't in `mapOptions`.** It's `monitorsManager.pollutant`. **None** isn't a value of
  it: None sets `monitorsDisplay.monitorsOn` to false. `syncPollutantUrl`
  (`src/lib/options/pollutant-url.svelte.ts`) keeps `?pollutant=` in step in both directions: a change
  adds a history entry, and filling in an address without a known pollutant replaces it, so Back can
  leave the map. Back and Forward go through the toolbar's `onchange`, so they are saved; a link isn't.
- **Groups:** `buildToolbar` (`src/lib/options/toolbar-groups.ts`) combines map-sdk's presets with
  monitor-map's own rows, EV Chargers and Wind, whose defaults sit beside them. Layers holds
  map-sdk's Fire & Smoke, Methane Plumes, Pesticide Sprays and Weather Stations rows, then EV
  Chargers, in that order. A station has a tooltip, no card or panel (`DEFERRED.md`). EV Chargers is
  a `group` row (id `evStations`, no value of its own) over `ev:lvl2` and `ev:lvl3`, both off by
  default. Settings' Marker Clusters is a switch per layer, from `clusterTypes`
  (`toolbar-groups.ts`): `clustered:monitors`, `clustered:sprayNotices` and `clustered:ev` (both EV
  levels).
- **Wiring:** `createMonitorMapToolbar` (`src/lib/options/monitor-map-toolbar.svelte.ts`) is shared by
  `MonitorMapLayout` and the spec harness. Its `onchange` calls `applyOptionChange`, which sends each
  change to `mapOptions`, the monitors manager, the weather stations store (its reading) or the
  basemap store.
- **Labels, help text and monitor types** come from map-sdk and the server's metadata. Only
  monitor-map's own rows are labeled here.
- **Saved settings** live in `src/lib/settings/` (`storage.ts`, `key.ts`, `entry.ts`, `prune.ts`,
  `saved-settings.svelte.ts`), on only when `configureMonitorMap` gets `savedSettings`. The order:
  saved values go into `mapOptions` before `initMapOptions` fills in defaults; the prune of keys the
  toolbar no longer offers runs after the metadata loads; Reset is monitor-map's own row, and only
  with saving on (otherwise map-sdk's Reset). A signed-in Reset leaves an empty entry, so a later
  read doesn't copy the signed-out settings back; only the signed-out key is removed. A remount in
  the same page keeps the session's settings and doesn't re-read storage. A user change with the map
  open applies that user's settings, pollutant included, even with `?pollutant=` in the URL, which
  only decides what the page opens with (`startupSelection`, `mountSelection`). An entry from 5.3
  or earlier is carried over wherever it is read, before it is applied and before the prune
  (`carrySaved`, `settings/carry.ts`): its `clustered` becomes each layer's switch, and its
  `evStations` the levels the person saw. The legend card's
  state is in the same entry, as `legend:collapsed` (`LEGEND_COLLAPSED_KEY` in `prune.ts`, kept by
  `pruneSaved` though it's no toolbar row) and in `mapOptions`: a click on its chevron saves it
  through the toolbar's `saveLegendCollapsed`; the phone's automatic fold when a panel opens doesn't.
  Reset deletes it, so the legend reopens.
- **Icons** are snippets in `MonitorMapLayout`; `row-icons.ts` has only the EV level markers.
- **Wide or narrow** is map-sdk's choice, measured on `MapShell`'s outer box (`layoutRoot`), so opening
  the panel doesn't collapse the toolbar. `isWideLayout()` (`src/lib/map/layout.ts`) is for event
  handlers only.

### What paints on top

- The legend (`src/lib/legend/LegendOverlay.svelte`) sits below `--mapsdk-toolbar-height` with no
  z-index, so map-sdk's toolbar, list and card paint above it.
- **One popup for every layer:** `mapPopups` (`src/lib/map/map-popup.svelte.ts`) opens an EV station's
  (`EvPopup`) or a methane plume's (`MethanePopup`), each in a `PopupFrame`, and closes any other. Its
  `shows()` lets a layer leave out the hover card of the feature the popup shows.
- The popup takes `z-1` (`MAP_POPUP_CLASS`): above the legend, and below map-sdk's
  toolbar, list and card.

### Wind, EV chargers and search

- **Wind** (`src/lib/wind/wind-plugin.ts`) is a custom layer over `@maptiler/weather`, which needs
  MapTiler's global `apiKey` set.
- **EV chargers** (`src/lib/ev-stations/`) come from the national lab's API, for the ZIP codes in
  `zip-codes.ts` (checked by `scripts/check-ev-zips.mjs`). **`developer.nlr.gov` is correct.** Don't
  change it to `nrel.gov`, the old domain.
- **Search** (`src/lib/search/`) finds monitors and places, and moves the map's camera.

### Monitor panel and chart

- `MonitorDetailPanel` fetches its own monitor (`src/lib/monitors/monitor-details.svelte.ts`), because
  the map's readings cover only monitors with a current reading for the map's pollutant.
- **Only an active monitor's readings count as current.** The API keeps returning an inactive monitor's
  last reading, however old. `choosePanelPollutant` (`src/lib/monitors/panel-pollutant.ts`) handles
  this.
- The panel fetches again when the store's readings are replaced. `DataChart` reloads on a
  `refreshTick` only while its date range is live.
- In `DataChart`, read a prop through a `$derived` in any effect that should react to its value: the
  panel recomputes what it passes on every refresh.

### Loading and cancelling

- **`monitorsManager.init()` is safe to call from several places.** Overlapping calls share one run. A
  rejection clears it, so a later call retries. Once initialized, it does nothing.
- **Pollutant:** an explicit `"pm25"` or `"o3"` wins over a call without one, and the latest explicit
  one wins.
- **Polling:** `{ autoUpdate: false }` loads without polling, unless another call sharing the run wants
  it. `MonitorMapLayout` stops polling on destroy and resumes it on mount.
- **Work the library starts itself** (panel, chart, subscription status) has its own
  `AbortController`, and a superseded call **resolves quietly**.
- **Time limits:** the panel's monitor and alert settings (15 seconds) and the chart (30) load through
  `withTimeLimit`, which rejects with a `TimeoutError` and never aborts the caller's own signal, so an
  aborted signal still means "replaced or closed". The map's first load is limited by map-sdk's
  monitors store and basemap (45 seconds a request). The load screen shows either's error, and Try
  again reloads only what failed (`src/lib/map/opening-load.ts`). The load screen shows once per page
  load; after that `MapShell` says over the map that the basemap failed.
- **A caller's signal** that aborts **rejects** with its reason. For the shared `init()` it ends only
  that caller's wait. The run stops only when every caller passed a signal and all of them aborted.
- `src/lib/abort.ts` has the helpers: `anySignal` (call its `dispose()`), `untilAborted` and
  `withTimeLimit`.

## Packaging

### Entries

`package.json` `exports` has three entries, built into `dist/lib`:

- **`.`** (`src/lib/index.ts`): the eager `monitorMapRoutes`, plus everything in `./core`.
- **`./core`** (`src/lib/core.ts`): the router context, `monitorsManager`, `configureMonitorMap`,
  `monitorMapConfig` and `monitorMapUserChanged`. Nothing in it may reach `@maptiler/sdk`,
  `@maptiler/weather`, maplibre or `uplot` at runtime.
- **`./routes`** (`src/lib/lazy-routes.ts`): `monitorMapRoutes` with the layout and panel loaded on
  demand.

All three share the same modules, so the singletons stay single. `npm run test:bundle`
(`tests/bundle/check-bundle.mjs`) checks these rules and `./core`'s exact exports; the release workflow
runs it too.

**Keep the dynamic imports in `src/lib/lazy-chunks.ts`, never in a wrapper component.** sv-router
treats any function whose source contains `() => import(...)` as a lazy route, and renders nothing until
it loads. `tests/client/lazy-routes.test.ts` guards this.

### The library build

- `svelte-package` rewrites `$lib` imports to relative paths and leaves `.svelte` files uncompiled, as
  Svelte libraries do. Raw `src/lib` ships for reference only.
- `LoadScreen.svelte` uses `<enhanced:img>`, so a host needs the `@sveltejs/enhanced-img` Vite plugin.
  That's why it's a peer dependency.
- A host's Tailwind must scan this package and map-sdk, import `@sjvair/map-sdk/theme.css`, and define
  the theme tokens. `dist/lib` ships no token CSS.

### The widget build

- A plugin in `vite.config.ts` keeps all CSS inside `#SJVAirMonitorMap`. The tokens are in
  `src/app.css` (light only).
- Assets loaded from JavaScript resolve through `window.__cdnUrl`, which the Django template defines.

### Versions

- `@sjvair/map-sdk` is pinned exactly, and `@maptiler/sdk` to map-sdk's own range (`~4.2.0`).
- `npm ls @maptiler/sdk svelte @sjvair/sdk` must show one version of each.
- Bump `version` in `package.json` before a release. A version with a `-` goes to npm's `next` tag.

## Code style

- Tabs, double quotes, no trailing commas, 100 columns. Run `npm run format` before committing.
- **Runes only** (`$state`, `$derived`, `$effect`), plus attachments or actions for DOM lifecycle.
- **Tailwind v4 utilities** and arbitrary values (`grid-cols-[2fr_1fr]`) over custom `<style>` blocks.
- `class:` can't take Tailwind classes with brackets or colons. Use a `$derived` class string, or a
  `<style>` block with named classes for complex responsive rules.
- **Never give a component and a rune module the same base name in one folder** (`Foo.svelte` and
  `foo.svelte.ts`): on macOS, `./foo.svelte` matches the component. Import rune modules with their full
  extension (`./foo.svelte.js`).
