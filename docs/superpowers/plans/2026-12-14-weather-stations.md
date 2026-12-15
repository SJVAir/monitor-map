# Weather Stations Row Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add map-sdk's "Weather Stations" layer to monitor-map: the store, the Layers row with its
five readings, the plugin in the draw order, and the 5.1.0 release pins.

**Architecture:** monitor-map only wires map-sdk 1.1.0's preset: `createWeatherStationsStore()`
joins the app-wide stores, `weatherStationsOptions()`'s row joins `buildToolbar`'s Layers group,
`weatherStationsPlugin()` joins `DRAW_ORDER` between `monitors` and `ev-l2`, and the toolbar's
reading goes to the store's `setReading`, as the pollutant goes to `monitorsManager`. No card, no
panel; a station shows map-sdk's tooltip.

**Tech Stack:** Svelte 5 runes, TypeScript, `@sjvair/map-sdk` 1.1.0 (unreleased: local tarball),
`@sjvair/sdk` 5.1.0 (unreleased), `@lucide/svelte`, Vitest (server, client, browser projects).

**Spec:** `docs/superpowers/specs/2026-12-14-weather-stations-row-design.md`; the main design is
map-sdk's `docs/superpowers/specs/2026-12-14-weather-stations-layer-design.md`
(`/home/alex/workspace/sjvair/map-sdk/.worktrees/weather-stations/`). Read both.

## Global Constraints

- Work in `/home/alex/workspace/sjvair/monitor-map/.worktrees/weather-stations`, branch
  `feat/weather-stations`. Commits are local until Task 8. No merges, releases, tags or publishing.
- No Claude/AI attribution anywhere: no `Co-Authored-By`, no "Generated with" line in commits or
  the PR.
- map-sdk 1.1.0 interfaces, used exactly:
  - `@sjvair/map-sdk/stores`: `createWeatherStationsStore(options?)`, `WeatherStationsStore`
    (`reading`, `setReading(r)`, `init({ signal }?)`, `pauseAutoUpdate()`, `resumeAutoUpdate()`,
    `initialized`, `status`, `dataSource`), `type WeatherReading`, `WEATHER_READINGS`
    (`temperature`, `humidity`, `dewpoint`, `wind`, `precipitation`),
    `type WeatherStationProperties`.
  - `@sjvair/map-sdk`: `weatherStationsPlugin({ id?, source, layerLabel })` (id default
    `"weather-stations"`), `weatherStationsOptions(map, { key?, readingKey?, icons? })` →
    `{ row: OptionCheckbox; defaults: OptionValues }`, defaults
    `{ weatherStations: false, "weatherStations:reading": "temperature" }`; `icons` is
    `{ row?: OptionIcon } & Partial<Record<WeatherReading, OptionIcon>>`.
- Icons (Lucide, `@lucide/svelte` suffixed names): `CloudSunIcon` (the row), `ThermometerIcon`,
  `DropletsIcon` (humidity), `DropletIcon` (dew point), `WindIcon` (wind reading),
  `CloudRainIcon` (precipitation).
- `DRAW_ORDER`: `wind`, `hms-smoke`, `hms-fire`, `collocation-sites`, `monitors`,
  `weather-stations`, `ev-l2`, `ev-l3`. `weather-stations` goes in `syncPlugins`' call **without**
  `deps` (stations never cluster).
- The Overlays → Wind row is unchanged. Every host gets the row; no setting hides it.
- The store is created in `src/lib/stores.svelte.ts`, which imports only `@sjvair/map-sdk/stores`;
  `./core` must stay engine-free (`npm run test:bundle`).
- Never commit `vendor/`, a `file:vendor/...` dependency, or a `package.json`/`package-lock.json`
  pointing at an unreleased build. Until Task 7, `git add` named files only, never `-A`.
- Final pins (Task 7 only): `version` `5.1.0`; `@sjvair/map-sdk` exactly `1.1.0`; `@sjvair/sdk` dev
  `npm:@jsr/sjvair__sdk@5.1.0`, peer `npm:@jsr/sjvair__sdk@^5.1.0`; README install line `^5.1.0`.
- Never print, hardcode or commit a key. The dev server reads `.env` (git-ignored).
- Code style: tabs, double quotes, no trailing commas, width 100; `npm run format` before each
  commit.
- A map-sdk gap is reported to the user, not worked around with CSS overrides or map-sdk internals.

## Review Focus

1. **Picking a reading while the layer is off** must still reach the store, so turning the layer on
   shows that reading, not Temperature. Test: Task 4, `applyOptionChange` calls `setReading` with
   `weatherStations` false.
2. **Remounting the layout** (open a monitor route elsewhere and come back, or toggle the layer on,
   off, on) must call the store's `init` once and keep the chosen reading. Test: Task 2,
   `initWhenWanted` calls `init` once across on/off/on.
3. **A reading value that isn't one of `WEATHER_READINGS`** (a stale saved value, a bad reset
   shape) must be ignored, not passed to the store. Test: Task 4, `applyOptionChange` with
   `"pressure"`.
4. **Reset with the layer on and Humidity picked** puts the layer off and Temperature back, in the
   store too. Test: Task 4, the toolbar spec's Reset test.
5. **Pollutant None** (monitors off) must not hide the stations, and both Wind rows on must draw
   the station arrows above MapTiler's wind. Test: Task 3, `wantedPlugins` and `beforeId`.

---

### Task 1: Local map-sdk 1.1.0 and SDK 5.1.0 in the worktree

No commit: this task leaves `package.json` and `package-lock.json` unchanged.

**Files:** none tracked. Creates `vendor/` (git-ignored), `node_modules/`, `.env` (git-ignored).

**Interfaces:**
- Produces: a worktree where `import { weatherStationsOptions } from "@sjvair/map-sdk"` and
  `getWeatherMeta` from `@sjvair/sdk` resolve, with one copy each of `@maptiler/sdk`, `svelte`,
  `@sjvair/sdk`.

- [ ] **Step 1: Install the committed dependencies.** Run `npm ci`. Expected: completes.

- [ ] **Step 2: Get the unreleased SDK tarball.** Use the one map-sdk's weather-stations plan
  (Task 1) builds with dnt: `$SCRATCH/sdk-npm/jsr-sjvair__sdk-5.1.0.tgz`, packaged as
  `@jsr/sjvair__sdk` 5.1.0. If it isn't there, build it with that plan's Task 1 Step 3 (the
  script lives in the scratchpad, not in any repo). Never publish an SDK prerelease to get one.
  The SDK spec for Step 4 is `"@sjvair/sdk@file:$SCRATCH/sdk-npm/jsr-sjvair__sdk-5.1.0.tgz"`.

- [ ] **Step 3: Pack map-sdk from its feature worktree.**
  Run: `MAP_SDK_DIR=/home/alex/workspace/sjvair/map-sdk/.worktrees/weather-stations npm run map-sdk:pack`
  Expected: the last line is `vendor/sjvair-map-sdk-1.1.0.tgz` (or the version map-sdk's branch
  has).

- [ ] **Step 4: Install both without saving.** One command, so map-sdk's `^5.1.0` peer is met:
  `npm install --no-save vendor/<tarball> <the SDK spec from Step 2>`. Any later plain
  `npm install` or `npm ci` drops them: repeat this step after one.

- [ ] **Step 5: Check single copies.** Run `npm ls @maptiler/sdk svelte @sjvair/sdk`. Expected: one
  copy of each, `@sjvair/map-sdk@1.1.0`, `@sjvair/sdk@5.1.0` (or its prerelease). If not, stop and
  report.

- [ ] **Step 6: Keys for the real-map check (Task 6).** `cp /home/alex/workspace/sjvair/monitor-map/.env .env`
  (git-ignored; do not print it). Run `git status --short`. Expected: empty.

- [ ] **Step 7: Baseline.** Run `npm run check` and `npm test`. Expected: both pass on the new
  packages before any code change. A failure here is a map-sdk 1.1.0 or SDK 5.1.0 change: report
  it before going on.

---

### Task 2: The weather stations store and its first-use init

**Files:**
- Modify: `src/lib/stores.svelte.ts`
- Create: `src/lib/weather-stations/init-when-wanted.svelte.ts`
- Test: `tests/client/init-when-wanted.test.ts`
- Modify (only if Step 6 fails as described): `tests/bundle/check-bundle.mjs:15`

**Interfaces:**
- Produces: `export const weatherStationsStore: WeatherStationsStore` from
  `src/lib/stores.svelte.ts` (default options: 10-minute poll).
- Produces: `initWhenWanted(store: Pick<WeatherStationsStore, "init">, isOn: () => boolean): void`
  in `src/lib/weather-stations/init-when-wanted.svelte.ts`. Registers an `$effect`; the first time
  `isOn()` is true it calls `store.init()` untracked and logs a rejection with `console.error`
  (never throws to the host). Never calls `init` again in that effect's life. Call during
  component setup.

- [ ] **Step 1: Write the failing test** (`client` project; use `inEffectRoot` from
  `tests/client/fake-map.svelte.ts` and `flushSync`):

```ts
it("does nothing while the layer is off", () => { /* isOn false → init not called */ });
it("inits the first time the layer is turned on", () => {
	// on = $state(false); start; on = true; flushSync() → init called once
});
it("inits once across on, off, on", () => { /* init toHaveBeenCalledTimes(1) */ });
it("logs a failed init and doesn't throw", async () => {
	// init rejects new Error("down") → console.error called with that error
});
```

- [ ] **Step 2: Run it.** `npx vitest run --project client tests/client/init-when-wanted.test.ts`
  Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `initWhenWanted` as in Interfaces, and add
  `export const weatherStationsStore = createWeatherStationsStore();` to `stores.svelte.ts` with the
  other stores (import from `@sjvair/map-sdk/stores`).

- [ ] **Step 4: Run it.** Same command. Expected: PASS, 4 tests.

- [ ] **Step 5: Bundle check.** Run `npm run test:bundle`.
  Expected: "Bundle check passed."

- [ ] **Step 6: Only if Step 5 fails with `"./core" pulls a map or chart dependency`:** `HEAVY` is
  `/maplibre|maptiler|uplot|weather/i` and tests chunk *code*, so the store's own text
  (`dataset: "weather"`, `getWeatherMeta`) can match `weather` with no engine present. Confirm by
  searching the eager chunks for `maplibre`/`maptiler`/`uplot`: if none appear, change `HEAVY` to
  `/maplibre|maptiler|uplot/i` and its comment to say `@maptiler/weather` is caught by `maptiler`
  (its built file `node_modules/@maptiler/weather/dist/maptiler-weather.js` contains "maptiler"
  30 times). Rerun; expected: passed, including the "check is blind" guard. If an engine name does
  appear, the store pulls the engine: stop and report it as a map-sdk gap.

- [ ] **Step 7: Commit.**

```bash
npm run format
git add src/lib/stores.svelte.ts src/lib/weather-stations/init-when-wanted.svelte.ts tests/client/init-when-wanted.test.ts
# plus tests/bundle/check-bundle.mjs if Step 6 changed it
git commit -m "feat: weather stations store, initialized on first use"
```

---

### Task 3: The plugin and its place in the draw order

**Files:**
- Create: `src/lib/weather-stations/weather-stations-plugin.ts`
- Test: `tests/browser/weather-stations-plugin.test.ts` (browser project: map-sdk's main entry
  loads CSS)
- Modify: `src/lib/options/plugin-order.ts`
- Modify: `tests/options/plugin-order.test.ts`, `tests/fixtures/option-defaults.ts`

**Interfaces:**
- Consumes: `weatherStationsPlugin` from `@sjvair/map-sdk`; `DataSource`,
  `WeatherStationProperties` types.
- Produces: `mapWeatherStationsPlugin(source: DataSource<WeatherStationProperties>): MapPlugin`,
  calling `weatherStationsPlugin({ id: "weather-stations", source, layerLabel: "Weather stations" })`
  (the `mapMonitorsPlugin` pattern in `src/lib/monitors/monitors-plugin.ts`).
- Produces: `PluginKey` includes `"weather-stations"`; `wantedPlugins` adds it when
  `values.weatherStations === true`, whatever `monitorsOn` and `pollutant` are.

- [ ] **Step 1: Write the failing tests.**

  `tests/browser/weather-stations-plugin.test.ts` (source stub as in
  `tests/browser/monitors-plugin.test.ts`):

```ts
it("is the weather-stations layer, unselectable, with a tooltip on tap", () => {
	const plugin = mapWeatherStationsPlugin(source);
	expect(plugin.id).toBe("weather-stations");
	expect(plugin.selectable).toBe(false);
	expect(plugin.tooltipOnTouch).toBe(true);
});
```

  `tests/fixtures/option-defaults.ts`: add `weatherStations: false,
  "weatherStations:reading": "temperature"`.

  `tests/options/plugin-order.test.ts`:

```ts
// DRAW_ORDER test: the Global Constraints list, weather-stations between monitors and ev-l2.
it("adds weather stations while they are on, even with monitors off", () => {
	expect(wantedPlugins(options({ weatherStations: true }), true, "pm25").has("weather-stations")).toBe(true);
	expect(wantedPlugins(options({ weatherStations: true }), false, null).has("weather-stations")).toBe(true);
	expect(wantedPlugins(options(), true, "pm25").has("weather-stations")).toBe(false);
});
it("draws weather stations above wind and monitors, below EV", () => {
	expect(beforeId("wind", new Set(["weather-stations"]))).toBe("weather-stations");
	expect(beforeId("monitors", new Set(["weather-stations", "ev-l2"]))).toBe("weather-stations");
	expect(beforeId("weather-stations", new Set(["monitors", "ev-l3"]))).toBe("ev-l3");
});
```

  The existing "is smoke, fire and monitors with the defaults" test stays as is (the fixture has
  the layer off).

- [ ] **Step 2: Run them.**
  `npx vitest run tests/options/plugin-order.test.ts` and
  `npx vitest run --project browser tests/browser/weather-stations-plugin.test.ts`.
  Expected: FAIL (order mismatch; module not found).

- [ ] **Step 3: Implement** the wrapper and the `DRAW_ORDER`/`wantedPlugins` changes from
  Interfaces. If `tooltipOnTouch` or `selectable` isn't what the test expects, the preset differs
  from map-sdk's spec: report it, don't override it here.

- [ ] **Step 4: Run them, plus the plugin sync spec.** The two commands above and
  `npx vitest run --project client tests/client/sync-plugins.test.ts`. Expected: all PASS.

- [ ] **Step 5: Commit.**

```bash
npm run format
git add src/lib/weather-stations/weather-stations-plugin.ts src/lib/options/plugin-order.ts tests/browser/weather-stations-plugin.test.ts tests/options/plugin-order.test.ts tests/fixtures/option-defaults.ts
git commit -m "feat: weather stations plugin between monitors and EV chargers"
```

---

### Task 4: The Layers row and the reading bridge

**Files:**
- Modify: `src/lib/options/toolbar-groups.ts` (`ToolbarIcons`, `buildToolbar`)
- Modify: `src/lib/options/monitor-map-toolbar.svelte.ts`
- Modify: `src/lib/options/option-values.svelte.ts` (`applyOptionChange`)
- Test: `tests/options/toolbar-groups.test.ts`, `tests/options/map-options.test.ts`,
  `tests/browser/toolbar-defaults.test.ts`, `tests/browser/options-toolbar.test.ts`,
  `tests/browser/ToolbarHarness.svelte`

**Interfaces:**
- Consumes: `weatherStationsOptions`, `WEATHER_READINGS`, `WeatherReading`,
  `WeatherStationsStore` from map-sdk.
- Produces: `ToolbarIcons` gains `weatherStations`, `weatherTemperature`, `weatherHumidity`,
  `weatherDewpoint`, `weatherWind`, `weatherPrecipitation` (all `OptionIcon`).
- Produces: `buildToolbar` input gains `weather: { row: OptionCheckbox; defaults: OptionValues }`.
  Layers rows become `[hms.row, <EV Chargers>, weather.row]`; `weather.defaults` spread into
  `defaults` after `hms.defaults`. Still five groups.
- Produces: `createMonitorMapToolbar(map, manager, icons, weather: Pick<WeatherStationsStore, "setReading">)`.
  It calls `weatherStationsOptions(map, { icons: { row: icons.weatherStations, temperature:
  icons.weatherTemperature, humidity: icons.weatherHumidity, dewpoint: icons.weatherDewpoint,
  wind: icons.weatherWind, precipitation: icons.weatherPrecipitation } })` once per map, outside
  the `$derived`, as `monitorsOptions` is, and passes it to `buildToolbar`. If the radio labels
  then don't follow the metadata once it loads, move the call into the `$derived` (as
  `hmsOptions`) and note why in a comment.
- Produces: `applyOptionChange`'s `targets` gains `weather: { setReading(reading: WeatherReading): void }`.
  For key `"weatherStations:reading"`: store the value in `mapOptions` as for any key, and call
  `targets.weather.setReading(value)` only when `WEATHER_READINGS` includes it.

- [ ] **Step 1: Write the failing unit tests.**

  `tests/options/toolbar-groups.test.ts`: add the six icon keys to `iconKeys`; add a fake
  `weather = { row: { kind: "checkbox", id: "weatherStations", label: "Weather Stations" },
  defaults: { weatherStations: false, "weatherStations:reading": "temperature" } }` passed by
  `build()`. Change "puts Fire & Smoke, then EV Chargers…" to expect three rows with
  `layers.rows[2]` `toBe(weather.row)`; the defaults test gains the two weather keys.

  `tests/options/map-options.test.ts`: `targets()` gains `weather: { setReading: vi.fn() }`.

```ts
it("passes a reading to the weather store, even with the layer off", () => {
	const t = targets();
	m.applyOptionChange({ weatherStations: false, "weatherStations:reading": "humidity" }, ["weatherStations:reading"], t);
	expect(t.weather.setReading).toHaveBeenCalledWith("humidity");
	expect(m.mapOptions["weatherStations:reading"]).toBe("humidity");
});
it("ignores a reading the store doesn't have", () => {
	const t = targets();
	m.applyOptionChange({ "weatherStations:reading": "pressure" }, ["weatherStations:reading"], t);
	expect(t.weather.setReading).not.toHaveBeenCalled();
});
```

  The reset-shaped test: add `"weatherStations:reading": "temperature"` to its `next` and expect
  `setReading("temperature")`.

- [ ] **Step 2: Run them.** `npx vitest run tests/options/toolbar-groups.test.ts tests/options/map-options.test.ts`
  Expected: FAIL (two rows; `setReading` not called).

- [ ] **Step 3: Implement** the `ToolbarIcons`, `buildToolbar` and `applyOptionChange` changes from
  Interfaces. Run Step 2's command. Expected: PASS.

- [ ] **Step 4: Write the failing browser tests.**

  `ToolbarHarness.svelte`: add the six icon keys; a `weather = { setReading: vi-free spy }` (a
  plain function recording calls, exposed through a new optional `onreading?: (r: string) => void`
  prop) passed as `createMonitorMapToolbar`'s fourth argument.

  `toolbar-defaults.test.ts`: pass `weather: weatherStationsOptions(map)`; the expected defaults
  gain `weatherStations: false, "weatherStations:reading": "temperature"`.

  `options-toolbar.test.ts` (labels are message keys without `english`):

```ts
it("puts Weather Stations after EV Chargers, its readings only while it's on", async () => {
	// open Layers; the checkboxes in order end with EV Chargers, mapsdk_options_weather_stations
	// radio "mapsdk_weather_reading_temperature" not in the document;
	// click the row → five radios visible, named mapsdk_weather_reading_{temperature,humidity,
	// dewpoint,wind,precipitation} in that order, temperature checked
});
it("passes a picked reading to the weather store", async () => {
	// row on, click radio "mapsdk_weather_reading_humidity"
	// → mapOptions["weatherStations:reading"] === "humidity", onreading called with "humidity"
});
```

  Reset test: before Reset, turn the row on and pick Humidity; after Reset, `toMatchObject` also has
  `weatherStations: false, "weatherStations:reading": "temperature"`, and `onreading` was last
  called with `"temperature"`.

- [ ] **Step 5: Run them.**
  `npx vitest run --project browser tests/browser/options-toolbar.test.ts tests/browser/toolbar-defaults.test.ts`
  Expected: FAIL (no row; harness type error).

- [ ] **Step 6: Implement** the `createMonitorMapToolbar` change from Interfaces. If the radio child
  doesn't draw under a checkbox in the narrow panel or the wide dropdown, or Reset leaves the radio
  as it was, that is a map-sdk gap (its spec says it checks this): report it.

- [ ] **Step 7: Run** Step 2's and Step 5's commands. Expected: all PASS. Then `npm run check`.
  Expected: 0 errors (`MonitorMapLayout` fails to type-check until Task 5 passes the new argument
  and icons; if so, note it and do Task 5 before committing both, or commit with Task 5).

- [ ] **Step 8: Commit.**

```bash
npm run format
git add src/lib/options/toolbar-groups.ts src/lib/options/monitor-map-toolbar.svelte.ts src/lib/options/option-values.svelte.ts tests/options/toolbar-groups.test.ts tests/options/map-options.test.ts tests/browser/toolbar-defaults.test.ts tests/browser/options-toolbar.test.ts tests/browser/ToolbarHarness.svelte
git commit -m "feat: Weather Stations row in Layers, its reading passed to the store"
```

---

### Task 5: Wire the layer into the map layout; record the deferred panel

**Files:**
- Modify: `src/lib/MonitorMapLayout.svelte`
- Modify: `DEFERRED.md`, `CLAUDE.md`

**Interfaces:**
- Consumes: `weatherStationsStore` (Task 2), `initWhenWanted` (Task 2),
  `mapWeatherStationsPlugin` (Task 3), the new `ToolbarIcons` keys and
  `createMonitorMapToolbar`'s fourth argument (Task 4).

- [ ] **Step 1: Icons.** Import `CloudSunIcon`, `ThermometerIcon`, `DropletsIcon`, `DropletIcon`,
  `CloudRainIcon` (`WindIcon` is already imported). Add snippets beside the others, size 18:
  `weatherStationsIcon` (`CloudSunIcon`, `#708090`, like the EV row), `weatherTemperatureIcon`
  (`#ff4500`), `weatherHumidityIcon` (`#1e90ff`), `weatherDewpointIcon` (`#4682b4`),
  `weatherWindIcon` (`#1e90ff`), `weatherPrecipitationIcon` (`#4682b4`). Map them in `icons`.

- [ ] **Step 2: Toolbar and store.** Pass `weatherStationsStore` as `createMonitorMapToolbar`'s
  fourth argument. Call `initWhenWanted(weatherStationsStore, () => mapOptions.weatherStations === true)`
  in setup. In `onMount` call `weatherStationsStore.resumeAutoUpdate()` beside
  `monitorsManager.resumeAutoUpdate()`; in `onDestroy` call `weatherStationsStore.pauseAutoUpdate()`
  beside `monitorsManager.pauseAutoUpdate()`.

- [ ] **Step 3: Plugin.** Add
  `"weather-stations": () => mapWeatherStationsPlugin(weatherStationsStore.dataSource)` to the
  second `syncPlugins` call (the one without `deps`), and add "weather stations" to that call's
  comment listing what takes no build-time option. Leave the `featureclick` handler as is: it
  routes only `monitors`, so a station never opens `/monitor/:id`. `MapShell` keeps the card off.

- [ ] **Step 4: DEFERRED.md** under "Open":

```markdown
- **A side panel for weather stations, with every reading and a chart.** _Deferred 2026-12-14
  (weather stations design)._ A station shows map-sdk's tooltip on hover and on a tap; there is no
  card (`MapView`'s card is one setting for the whole map, and monitor-map has it off) and no
  panel. **Why deferred:** a bigger piece; the tooltip covers the first version. **Revisit when**
  users ask for station history, or the dashboard adopts the layer.
```

- [ ] **Step 5: CLAUDE.md** (the worktree's restructured one). "Map and data": the **Stores**
  bullet adds weather stations (init on first turn-on, paused and resumed with the layout); the
  **Draw order** list gains `weather-stations` between `monitors` and `ev-l2`; the **`syncPlugins`**
  bullet's "the rest" includes it. "Options and toolbar": **Groups** says Layers also holds
  map-sdk's Weather Stations row, and **Wiring** says `applyOptionChange` also sends the reading to
  the weather stations store; one line that a station has a tooltip, no card or panel
  (`DEFERRED.md`). "Versions" names no pins, so nothing changes there.

- [ ] **Step 6: Verify.** `npm run check` (expected 0 errors), `npm run lint` (expected clean),
  `npx vitest run --project browser tests/browser/options-toolbar.test.ts tests/browser/map-layout-root.test.ts`
  (expected PASS).

- [ ] **Step 7: Commit.**

```bash
npm run format
git add src/lib/MonitorMapLayout.svelte DEFERRED.md CLAUDE.md
git commit -m "feat: weather stations layer on the map; defer a station panel"
```

---

### Task 6: Legend-stacking and the real map

No commit unless a fix is needed (then a separate `fix:` commit with its test).

- [ ] **Step 1: legend-stacking in Chromium.**
  `npx vitest run --project browser tests/browser/legend-stacking.test.ts`. Expected: PASS.

- [ ] **Step 2: legend-stacking in WebKit** (Playwright version from
  `node -p 'require("playwright/package.json").version'`, 1.65.0 at writing):

```bash
podman run --rm --ipc=host --network host -e VITEST_BROWSER=webkit \
  -v "$PWD":/work:Z -w /work mcr.microsoft.com/playwright:v1.65.0-noble \
  npx vitest run --project browser tests/browser/legend-stacking.test.ts
```

  Run it three times. Report pass/fail per run. Whatever the result, the row cannot change what the
  spec measures: `LegendStackingHarness.svelte` builds its own two groups of 14 rows and never uses
  `buildToolbar`. Say so in the report; the flake stays `DEFERRED.md`'s "Do first" entry, not this
  branch's work.

- [ ] **Step 3: Servers.** `curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/api/2.0/monitors/weather/meta/`
  (the sjvair.com branch's `api:v2:monitors:weather-meta`; adjust the prefix to the server's v2
  path). Expected `200`. If `:8000` is down or answers 404, stop and ask the user to start
  sjvair.com's branch; don't start it from here. Then `ss -ltnp | grep 5173`: a server there is the
  user's (serving the main checkout, not this worktree): never kill or restart it. Start this
  worktree's own: `npx vite dev --port 5199 --strictPort` in the background, note its process id.
  If the browser reports CORS errors from `:8000` for port 5199, stop the server and ask the user.

- [ ] **Step 4: The checks** (headless Chrome per the repo's browser-QA notes, or the user's
  browser), at desktop width and at 390×844 with touch:
  - The row in Layers after EV Chargers; turning it on shows Temperature markers on CIMIS stations
    only (no PurpleAir monitors among them).
  - Each reading: Humidity, Dew Point, Wind, Precipitation redraw the markers and the legend
    section (blocks, title, units, the siting note or the wind note).
  - Wind: arrows rotated, calm stations as circles; Overlays → Wind on at the same time draws under
    the arrows.
  - Inactive stations grey, no label.
  - Tooltip on hover; on a phone tap, the tooltip, no panel, no route change.
  - The Wind legend's eight blocks at phone width.
  - Reset puts the layer off and Temperature back.
  - Network: one `monitors/weather/meta/` request; `current/...?dataset=weather` only after the row
    is first turned on.

- [ ] **Step 5: Stop the server you started** (by its process id) as soon as the checks are done.
  Report each check's result in plain words; a map-sdk defect goes to the user as a map-sdk gap.

---

### Task 7: Release pins (the last commit; waits for publishing)

Runs only once the user says map-sdk 1.1.0 and `@sjvair/sdk` 5.1.0 are published. Until then, do
Task 8 against the local installs and leave the PR as draft; come back here after publishing.

**Files:**
- Modify: `package.json`, `package-lock.json`, `README.md`

- [ ] **Step 1: Pins.** `package.json`: `"version": "5.1.0"`; `"@sjvair/map-sdk": "1.1.0"`;
  devDependency `"@sjvair/sdk": "npm:@jsr/sjvair__sdk@5.1.0"`; peer
  `"@sjvair/sdk": "npm:@jsr/sjvair__sdk@^5.1.0"`. Run `npm install` (this also replaces the
  `--no-save` tarballs). Check `npm view @sjvair/map-sdk dist-tags --prefer-online` first: npm
  can list a new release minutes late.

- [ ] **Step 2: Single copies.** `npm ls @maptiler/sdk svelte @sjvair/sdk`. Expected: one each,
  map-sdk 1.1.0, SDK 5.1.0. `git status --short` shows no `vendor/`.

- [ ] **Step 3: README.** Install line
  `npm install @sjvair/monitor-map "@sjvair/sdk@npm:@jsr/sjvair__sdk@^5.1.0"`; the sentence after it
  says `@sjvair/sdk` 5.1 or later. README.md:159 ("Migrating from 4.x") says the peer is `^5.0.0`;
  that becomes `^5.1.0` too.

- [ ] **Step 4: Verify.** `npm run check` and `npm test`. Expected: both pass.

- [ ] **Step 5: Commit.**

```bash
npm run format
git add package.json package-lock.json README.md
git commit -m "chore: 5.1.0 on map-sdk 1.1.0 and SDK 5.1.0"
```

---

### Task 8: Full checks, working notes, push, draft PR

- [ ] **Step 1: Working notes.** Add to `docs/working-notes.md` what cost time, at least: how an
  unreleased `@sjvair/sdk` was installed together with a packed map-sdk (Task 1's method, the
  `--no-save` install, and that `npm ci` drops it); `test:bundle`'s `HEAVY` change if Task 2
  Step 6 happened; anything the real-map check (Task 6) taught. No live values. Commit:

```bash
npm run format
git add docs/working-notes.md
git commit -m "docs: working notes from the weather stations row"
```

- [ ] **Step 2: Full checks.** `npm run check`, `npm run lint`, `npm test`, `npm run test:bundle`.
  Expected: 0 errors, clean, all specs pass, "Bundle check passed." Report each in plain words.
  `git status --short`: empty (no `vendor/`, no changed `package.json` before Task 7).

- [ ] **Step 3: Push.** `git fetch origin`, then `git push -u origin feat/weather-stations`.

- [ ] **Step 4: Draft PR** (no attribution line):

```bash
gh pr create --draft --base main --head feat/weather-stations \
  --title "feat: Weather Stations layer (5.1.0)" --body-file <scratchpad>/pr-body.md
```

  Body:

```markdown
Adds map-sdk's Weather Stations layer: a row in Layers after EV Chargers with five readings
(Temperature, Humidity, Dew Point, Wind, Precipitation), the store created with the app-wide
stores, and the plugin drawn between monitors and EV chargers. A station shows a tooltip on hover
and on a tap; no card or panel (deferred in `DEFERRED.md`). The Overlays → Wind row is unchanged.

Every host gets the row: it is part of the library's layout.

Spec: `docs/superpowers/specs/2026-12-14-weather-stations-row-design.md`.

## Release order

- **Draft until `@sjvair/map-sdk` 1.1.0 and `@sjvair/sdk` 5.1.0 are published.** The pins commit
  (map-sdk exactly 1.1.0, SDK dev 5.1.0 and peer `^5.1.0`, version 5.1.0) lands then.
- **Merge only after the sjvair.com PR (`current/<entry_type>/?dataset=weather` and
  `monitors/weather/meta/`) is merged and deployed.** A merge to `main` reaches production
  through sjvair.com's build. Against a server without those endpoints the layer draws nothing
  and the legend says the data isn't available.

## For the 5.1.0 release notes

- The Layers menu gains a Weather Stations row.
- Requires `@sjvair/sdk` 5.1.0 or later (peer `^5.1.0`), as map-sdk 1.1.0 does.

## Checks

<check, lint, test, test:bundle results; legend-stacking in Chromium and WebKit; the real-map
check's results>
```

- [ ] **Step 5: After Task 7 lands:** rerun Step 2, push again. The PR stays draft; marking it ready
  and merging are the user's.
