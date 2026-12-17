# Pesticide Sprays row

_2026-12-16._ monitor-map's part of the "Pesticide Sprays" layer. The main design (decisions,
data, markers, card, legend) is map-sdk's
`docs/superpowers/specs/2026-12-16-spray-notices-layer-design.md`; this file covers only what
changes here.

## The user's decisions (2026-12-16)

- A "Pesticide Sprays" checkbox in Layers with Lucide's **Paint Gun** icon, off by default.
- Layers order: Fire & Smoke, Pesticide Sprays, Weather Stations, **EV Chargers last** (EV moves
  from second to fourth).
- The layer is map-sdk's spray-notices preset (store, plugin, card, row), not monitor-map's own.

## Changes

- **Pin `@sjvair/map-sdk` 1.4.0** (the release carrying the preset). Until it exists, test with
  `npm run map-sdk:pack` and `npm install --no-save` (never committed; `docs/working-notes.md`).
- **`@lucide/svelte`:** upgraded, not the path embedded. `paint-gun` first ships in 1.75.0
  (installed 1.46.0 lacks it; latest 1.93.0). The range becomes `^1.75.0` and the lockfile the
  latest 1.x. The 12 other icons monitor-map imports (chevrons, credit-card, x, zap, bell-check,
  bell-off, info, map-pin, search, maximize, square-x) all exist in 1.93.0; the plan checks their
  look in the toolbar and panel, and a 1.x minor adds icons without renaming. `PaintGunIcon` is
  imported from `@lucide/svelte/icons/paint-gun` like the others.
- **Store:** `createSprayNoticesStore()` in `src/lib/stores.svelte.ts` (from
  `@sjvair/map-sdk/stores`, so `./core` stays off the map engine). `init` on the first turn-on,
  and it refreshes only while the row is on (`pollWhenWanted`), as the weather stations store;
  `MonitorMapLayout` also pauses it on destroy.
- **Toolbar:** `buildToolbar` (`src/lib/options/toolbar-groups.ts`) takes a `sprayNotices`
  preset result (`sprayNoticesOptions(map, { icons: { row } })`, called inside the toolbar's
  `$derived`, as weather is) and orders Layers `hms.row`, spray notices, `weather.row`, EV
  Chargers. Its default (`sprayNotices: false`) joins `defaults`. A `sprayNotices` icon snippet
  joins `ToolbarIcons` and `MonitorMapLayout`'s icons.
- **Draw order:** `spray-notices` joins `DRAW_ORDER` after `hms-fire`, before
  `collocation-sites` (under the monitors). `wantedPlugins` adds it when `sprayNotices` is true.
  It goes in the `syncPlugins` call whose `deps` read `clustered`, since its clusters follow the
  Clusters setting.
- **Saved settings:** `sprayNotices` is saved like any other toolbar value; nothing to prune.
- **Docs:** `CLAUDE.md` (stores, draw order, Layers), `docs/working-notes.md` for what costs
  time.

## Not changing

The `.`, `./core` and `./routes` exports; mobile's API; the EV, weather and HMS rows' behaviour
(only EV's position).

## Tests

`toolbar-groups` (row order, the new default), `plugin-order` (`DRAW_ORDER`, `wantedPlugins`),
the toolbar browser spec's harness (the row shows, toggles, is saved and reset), and
`test:bundle` (no new heavy import on `./core`).

## Release

monitor-map **5.3.0**, in this branch, after map-sdk 1.4.0 is published. A merge to `main`
reaches production (sjvair.com builds `main` unpinned). Each merge and release needs the user's
yes.

## Addendum: the legend's open state is saved (the user, 2026-12-16)

Asked after viewing the layer, approved as proposed, shipping in the same 5.3.0.

- A click on the legend card's chevron saves whether the legend is open or folded. The phone's
  automatic fold when a monitor panel opens (and unfold when it closes) is not saved.
- On load the legend opens as it was last left; with nothing saved it starts open, as before.
- The value lives in the same saved-settings entry. `pruneSaved` keeps it although it isn't a
  toolbar row.
- Only with saving on (`configureMonitorMap({ savedSettings })`); otherwise nothing changes.
- **Reset reopens the legend** (the user's decision): Reset means back to how the map first looked.
- The saved-settings rules hold: a user switch applies that user's entry; a remount in the same page
  keeps the session's state and doesn't re-read storage; blocked storage changes nothing.
