# Weather Stations row

_2026-12-14._ monitor-map's part of the "Weather Stations" layer. The design, the user's decisions
and the release order are in map-sdk's
`docs/superpowers/specs/2026-12-14-weather-stations-layer-design.md`; this covers only what
monitor-map adds. Needs `@sjvair/map-sdk` 1.1.0 and `@sjvair/sdk` 5.1.0.

## What changes

- **Store:** `src/lib/stores.svelte.ts` creates map-sdk's `createWeatherStationsStore()` once,
  with the other app-wide stores (it imports only `@sjvair/map-sdk/stores`, so `./core` stays
  engine-free). Its `init` runs when the row is first turned on; `MonitorMapLayout` pauses it on
  destroy and resumes it on mount, as for the monitors store.
- **Row:** `buildToolbar` (`src/lib/options/toolbar-groups.ts`) takes map-sdk's
  `weatherStationsOptions(map, { icons })` result and puts its row in Layers after EV Chargers.
  Its defaults join `defaults` (off; Temperature). `ToolbarIcons` gains the row's and the five
  readings' icons, snippets in `MonitorMapLayout` from `@lucide/svelte`: `CloudSun` (the row),
  `Thermometer`, `Droplets`, `Droplet` (dew point), `Wind`, `CloudRain`.
- **Options to store:** `onOptionsChange` passes `weatherStations:reading` to the store's
  `setReading`, as the pollutant is bridged to `monitorsManager`.
- **Plugin and draw order:** `weather-stations` joins `DRAW_ORDER`
  (`src/lib/options/plugin-order.ts`) between `monitors` and `ev-l2`, and `wantedPlugins` wants it
  while `weatherStations` is on. It goes in `syncPlugins`' call without `clustered` (stations
  never cluster).
- **Wind overlay:** unchanged. "Overlays → Wind" is MapTiler's forecast model; "Layers → Weather
  Stations → Wind" is what stations measured. Both can be on; the overlay draws first
  (`DRAW_ORDER`'s bottom), so station arrows sit above it.
- **Tooltip, no card, no side panel** (decided 2026-12-14): a station shows map-sdk's tooltip on
  hover, and on a tap on phones (the preset sets `tooltipOnTouch: true`). `MapShell` keeps
  `MapView`'s card off, as today: it is one setting for the whole map. A station never routes to
  `/monitor/:id`. Recorded in `DEFERRED.md` (a station panel with every reading and a chart; why:
  bigger piece, the tooltip covers the first version; revisit: users ask for station history, or the
  dashboard adopts the layer).

## Checks

- Toolbar spec: the row, its radio child and defaults; Reset puts Temperature back and turns the
  layer off.
- The longer Layers menu: run `tests/browser/legend-stacking.test.ts` in Chromium and WebKit
  (`docs/working-notes.md`'s podman command). The spec is already flaky in CI's WebKit job
  (`DEFERRED.md` "Do first"); if it fails, say whether the row changes the layout it measures.
- `npm run test:bundle`: the store stays off `./core`'s eager path.
- A real-map check against a local server running the sjvair.com branch: each reading, wind
  arrows, inactive stations, the tooltip on hover and on a phone tap, the legend, both Wind rows on together, phone width.

## Release

`package.json` 5.1.0 in the PR, `@sjvair/map-sdk` pinned exactly to 1.1.0, and the SDK's dev pin
and peer range 5.1.0 / `^5.1.0`: map-sdk is an ordinary dependency whose own SDK peer range is
`^5.1.0`, so a host on SDK 5.0 would get a peer conflict. README's install line moves to `^5.1.0`. A
merge to `main` reaches production through sjvair.com's unpinned build, and others deploy
sjvair.com too. **So this PR merges only after the sjvair.com PR (`?dataset=weather` and
`monitors/weather/meta/`) is merged and deployed.** If it ever runs against a server without
them, map-sdk's store keeps only `cimis` stations (none) and the legend says the data isn't
available; the row stays and fills in once the server has the endpoints.

**Every host gets the row.** It is part of `buildToolbar`, which the library's layout uses, so a
library host on 5.1.0 shows it too. There is no setting to hide it (the user's decision,
2026-12-14). The 5.1.0 release notes say the Layers menu gained the row and that 5.1.0 needs `@sjvair/sdk`
5.1.0.

## Calls made by the designer (check these)

- Lucide icons: CloudSun for the row; Thermometer, Droplets, Droplet, Wind, CloudRain for the
  readings.
- `weather-stations` draws between `monitors` and `ev-l2`, above the Wind overlay.
- No host setting to hide the row (approved by the user, 2026-12-14).
- SDK peer range `^5.1.0`, which follows from map-sdk 1.1.0's own range.
