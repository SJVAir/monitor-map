# Methane Plumes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add map-sdk 1.6.0's methane plumes to the monitor map, with a popup shared with EV Chargers.

**Architecture:** The layer follows Pesticide Sprays (store, row, plugin, draw order) without clusters. EV's popup code becomes a general `mapPopups`, which both layers use. The escape hatch's decision moves into a function that can be tested.

**Tech Stack:** Svelte 5 (runes), `@sjvair/map-sdk` 1.6.0, `@sjvair/sdk` 5.6.0, `@maptiler/sdk` 4.2, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-methane-plumes-design.md`

## Global Constraints

- `@sjvair/map-sdk` exactly `1.6.0`; `@sjvair/sdk` peer `npm:@jsr/sjvair__sdk@^5.6.0`, dev `5.6.0`; package version `5.5.0`. `maplibre-gl` must not move.
- Plugin id `methane-plumes`; option key `methanePlumes`; label `map.messages("mapsdk_methane_row")`.
- `/core` must not reach the map engine: stores import only `@sjvair/map-sdk/stores`.
- Tabs, double quotes, no trailing commas, 100 columns. Runes only. Lucide icons by subpath.
- Other repos are read-only. No subscription writes. Don't start, stop or restart the local stack.
- No AI attribution. Never print or commit a key.
- Browser specs: await `expect.element(locator)` before `locator.element()`. Check that a new spec first fails for the reason meant.

## Review Focus

1. A plain link in sjvair.com's header, clicked with the map open: still a full page load (Task 2).
2. A plume clicked before the metadata arrives: the explorer link appears in the open popup (Task 4).
3. A plume clicked while an EV popup is open: only the plume's popup remains (Task 3).
4. A server without the endpoints: the legend says so and the other layers draw (Task 6).
5. The layer turned off with its popup open: the popup closes (Task 3).

---

### Task 1: Versions

**Files:** `package.json`, `package-lock.json`

- [ ] Set the versions above, run `npm install`, and check `npm ls @maptiler/sdk svelte @sjvair/sdk maplibre-gl` shows one of each, with `maplibre-gl` still 5.24.0.
- [ ] Run `npm run check` and `npx vitest run --project server --project client`: both pass.
- [ ] Commit: `chore: @sjvair/map-sdk 1.6.0, @sjvair/sdk ^5.6.0; 5.5.0`

### Task 2: Links that open elsewhere leave the map alone

**Files:** Create `src/lib/map/escape-hatch.ts`; modify `src/lib/map/MapShell.svelte`; test `tests/browser/escape-hatch.test.ts` (real anchors resolve `href`).

**Produces:** `escapesMap(anchor: HTMLAnchorElement, event: MouseEvent, routes: { rootPath: string; knownRoutes: string[] }): boolean`, true when the hatch should load `anchor.href` in full.

- [ ] Write the specs, with `rootPath: "/"` and `knownRoutes: ["/monitor/"]` unless named:

| Link or click | Expected |
| --- | --- |
| `/tools/emissions/` | true |
| `/` and `/monitor/abc` | false |
| `https://example.org/page` (no target) | true |
| `/tools/emissions/` with `target="_blank"` | false |
| `https://maps.google.com/?q=x`, `_blank`, `rootPath: "/monitor-map"` | false |
| `/file.csv` with `download` | false |
| `/tools/emissions/` with ctrl, meta, shift or alt held | false |
| `tel:+15551234567` | false |
| an `<a>` without `href` | false, and doesn't throw |

- [ ] Run `npx vitest run --project browser tests/browser/escape-hatch.test.ts`: fails, no such module.
- [ ] Write `escapesMap` and call it from `MapShell`'s listener. The capture phase, `stopImmediatePropagation` and `pageshow` stay as they are.
- [ ] Run it again: passes. Commit: `fix: links that open in a new tab no longer move the map page`

### Task 3: One popup for every layer

**Files:** Move `src/lib/ev-stations/popup-placement.ts` to `src/lib/map/` and its spec to `tests/map/`; move `src/lib/ev-stations/station-popup.svelte.ts` to `src/lib/map/map-popup.svelte.ts` and its spec to `tests/browser/map-popup.svelte.test.ts`. Create `src/lib/map/PopupFrame.svelte`. Modify `EvPopup.svelte`, `ev-plugin.svelte.ts`, `MonitorMapLayout.svelte`, `LegendOverlay.svelte` (comment), `tests/browser/legend-stacking.test.ts`, `tests/browser/ev-plugin.test.ts`.

**Produces:**

```ts
export const MAP_POPUP_CLASS: string; // includes "z-1"
export interface MapPopupRequest {
	pluginId: string;
	refKey: string;
	lngLat: [number, number];
	touch: boolean;
	/** Mounts the content in `target`; `onclose` is for its Close button. */
	mount(target: HTMLElement, onclose: () => void): Record<string, unknown>;
}
export interface MapPopups {
	open(request: MapPopupRequest): void;
	close(): void;
	/** Reactive: whether the open popup is this feature's. */
	shows(pluginId: string, refKey: string): boolean;
}
export function mapPopups(map: MapContext): MapPopups;
```

`PopupFrame` takes `{ onclose: () => void; children: Snippet }` and has EV's Close button and outer box. `evPlugin`'s options gain `showsTooltip?: (refKey: string) => boolean`.

- [ ] Write the specs. The stand-in `Popup` must now fire its `close` listener on `remove()`:
  - the two `closeOnClick` specs, on the new signature;
  - `shows("ev-l2", "a")` is true once open, false for `("ev-l3", "a")` and `("ev-l2", "b")`, false after `close()`;
  - opening `("methane-plumes", "p")` over `("ev-l2", "a")` removes the first popup, unmounts its content, and only the second shows;
  - when `map.plugins` loses the popup's plugin, it closes; losing another plugin leaves it open;
  - `evPlugin(..., { showsTooltip })` carries `showsTooltip` through.
- [ ] Run both specs: they fail on the missing module and the missing option.
- [ ] Do the move and the change. The layout passes `encodeRef(ref)` as `refKey`, and gives each EV plugin `showsTooltip: (key) => !popups.shows(id, key)`. The popup's `--popover` colors and hidden tip go in `PopupFrame`'s `<style>`, as `:global` rules under a `monitor-map-popup` class that `MAP_POPUP_CLASS` includes, so they beat maplibre's unlayered CSS.
- [ ] Run `map-popup`, `ev-popup`, `ev-plugin`, `legend-stacking` and `tests/map/`: pass. Commit: `refactor: one map popup for every layer; fix: no hover card over an open station popup`

### Task 4: The plume popup and plugin

**Files:** Create `src/lib/methane-plumes/MethanePopup.svelte` and `src/lib/methane-plumes/methane-plumes-plugin.ts`; test `tests/browser/methane-popup.test.ts` and `tests/browser/methane-plumes-plugin.test.ts`.

**Consumes:** `PopupFrame`.
**Produces:** `MethanePopup` with props `{ source: MethanePlumeProperties; meta: MethaneMeta | null; messages: MessageProvider; format: FormatProvider; onclose: () => void }`, and `mapMethanePlumesPlugin(store: MethanePlumesStore, options: { layerLabel: string; showsTooltip: (refKey: string) => boolean }): MapPlugin`.

- [ ] Write the specs:
  - with `meta: null` there is no explorer link; after `rerender` with a `meta` whose `source_area` link is `https://www.sjvair.com/tools/emissions/near/methane/?radius=1`, the link's `href` has that path with the source's `lat` and `lng`, and `target` is `_blank`;
  - the title's text lines don't overlap the Close button (as in `ev-popup.test.ts`), and clicking Close calls `onclose` once;
  - the plugin has id `methane-plumes`, `tooltipOnTouch` false, `selectable` false, and its `showsTooltip` is the one passed.
- [ ] Run them: they fail on the missing modules. Build both files (`link: true` on `MethanePlumeCard`), run again: pass.
- [ ] Commit: `feat: the methane plume popup and plugin`

### Task 5: The row, the store and the map

**Files:** `src/lib/stores.svelte.ts`, `src/lib/options/plugin-order.ts`, `toolbar-groups.ts`, `monitor-map-toolbar.svelte.ts`, `src/lib/MonitorMapLayout.svelte`; tests `tests/options/plugin-order.test.ts`, `tests/options/toolbar-groups.test.ts`, `tests/browser/toolbar-defaults.test.ts`, `options-toolbar.test.ts`, `saved-settings.test.ts`, `ToolbarHarness.svelte`, `tests/fixtures/option-defaults.ts`.

**Produces:** `methanePlumesStore`; `buildToolbar`'s input `methane: { row; defaults }`; `ToolbarIcons.methanePlumes`.

- [ ] Write the specs:
  - `DRAW_ORDER` has `methane-plumes` between `hms-smoke` and `hms-fire`; `wantedPlugins` has it only while `methanePlumes` is true, monitors on or off;
  - Layers' row ids are `fireAndSmoke, methanePlumes, sprayNotices, weatherStations, evStations`; `defaults.methanePlumes` is false;
  - a saved `{ methanePlumes: true }` opens with the row on and is still stored after the prune; Reset turns it off and clears it; clicking the row saves `methanePlumes: true`.
- [ ] Run those files: the new checks fail on the missing row.
- [ ] Wire it as Pesticide Sprays is, with `FactoryIcon` (`@lucide/svelte/icons/factory`, size 18, `#708090`). In the layout: `initWhenWanted(store, isOn, "Methane plumes")`, `pollWhenWanted`, `pauseAutoUpdate()` in `onDestroy`, the plugin in the `syncPlugins` call without `deps`, and a `featureclick` branch that opens `MethanePopup` with `meta` as a getter over `methanePlumesStore.meta`.
- [ ] Run those files, `npm run check` and `npm run test:bundle`: pass. Commit: `feat: methane plumes in the Layers menu`

### Task 6: Check it in the real map

- [ ] `npm run dev` against the local stack (use the user's server on 5173 if one is up; leave it running). By script, in desktop Chromium and at phone size with `tap()` for every step:
  - plumes draw above smoke and below fire, enlarged when zoomed out; the legend and Carbon Mapper's credit show;
  - a plume's popup is fully in view, with no hover card over it; the explorer link and EV's Google Maps link each open one tab, and the map's URL doesn't change;
  - EV and plume popups replace each other; turning the layer off and switching the basemap close the popup; a tap elsewhere closes one a tap opened;
  - a header-style link to another page still loads it;
  - with both methane endpoints forced to 404, the legend reads "Methane plumes couldn't be loaded." and the monitors, fire and EV still draw.
- [ ] Fix what fails, each with a spec where one can catch it. Stop any server started here.

### Task 7: Docs and the full checks

**Files:** `README.md`, `CLAUDE.md`, `DEFERRED.md`, `docs/working-notes.md`

- [ ] README: methane plumes in the layer list; `^5.6.0` in the install line and wherever it says `^5.1.0` is needed now; the plumes need sjvair.com #377, and an app needs native HTTP for their images.
- [ ] CLAUDE.md: stores, `DRAW_ORDER`, Layers order, the shared popup and the escape hatch's exceptions.
- [ ] `DEFERRED.md`: Wind's three WebGL errors, seen in the iOS 26.5 simulator and desktop Chromium, wind still draws; the likely source is `@maptiler/weather` 4.0.1's particle layer, not proven; 5.0.0 needs `@maptiler/sdk` 5. **Revisit when** map-sdk moves to MapTiler SDK 5, or wind stops drawing.
- [ ] `docs/working-notes.md`: the `expect.element` before `.element()` note, and anything Task 6 taught.
- [ ] Run at the same time: `npm run check`, `npm run lint`, `npm test`; then `npm run test:bundle` and `npm run build`. All pass. Commit: `docs: methane plumes`
- [ ] Whole-branch review, then ask the user before pushing and opening the PR. Its description carries the release notes: hosts need `@sjvair/sdk` `^5.6.0`; the plumes need sjvair.com #377; an app needs native HTTP for the images; 5.6.0 also fixes the phone verification code request; the new-tab link and EV hover card fixes.
