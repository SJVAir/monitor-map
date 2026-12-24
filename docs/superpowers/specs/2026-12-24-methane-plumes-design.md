# Methane plumes layer

_2026-12-24, approved by the user._ Carbon Mapper's methane plumes on the monitor map, for every
host. The layer itself (data, images, card, legend, words) is map-sdk 1.6.0's; this file covers
only what changes here.

## The user's decisions

- A standard layer: a "Methane Plumes" checkbox in Layers, off when the map opens, with no
  `MonitorMapConfig` option to leave it out. Lucide's **Factory** icon, in its neighbors' gray.
- Layers order: Fire & Smoke, **Methane Plumes**, Pesticide Sprays, Weather Stations, EV Chargers.
- Drawn above smoke and below fire.
- A click opens a popup with a link to the source's area in the Facility Emissions explorer. The link
  stays although signed-out visitors reach the sign-in page first. No links in the legend.
- One popup at a time across EV Chargers and plumes. One a mouse opened stays until closed; one a tap
  opened closes on a tap elsewhere (as EV's does).
- No dark-mode work. `card` stays off in `MapShell`.
- The WebGL errors Wind logs go in `DEFERRED.md`.

## Checked before designing

- **`MapShell`'s escape hatch breaks new-tab links.** On www.sjvair.com, clicking the "© MapTiler"
  credit (`target="_blank"`) opened its tab and also moved the map's tab. The explorer link would do
  the same. The EV popup's Google Maps link escapes only because its path is `/`, which the handler
  takes for the map's root.
- **The EV hover card covers its popup** when the popup opens above the station.
- **sv-router ignores** links with `target` or `download`, clicks with a modifier key, and other
  origins, so the escape hatch doesn't have to catch the first three.
- **Wind's WebGL errors** also appear in desktop Chromium on the live site, so they aren't iOS's.

## Changes

- **Versions:** `@sjvair/map-sdk` `1.6.0`; `@sjvair/sdk` peer `^5.6.0`, dev `5.6.0`; ours 5.5.0.
- **Popup:** `stationPopups` becomes `mapPopups` in `src/lib/map/`, which opens any content. The Close
  button moves out of `EvPopup` into a shared frame. The popup takes `--popover` and
  `--popover-foreground`. It says which feature it shows, so both layers hide that one's hover card.
- **Escape hatch:** leaves alone links with `target` or `download`, modified clicks, addresses that
  aren't http(s) (`tel:`), and anchors with no `href`. Plain links to other pages still load in full.
- **Layer:** store in `stores.svelte.ts`, loaded on the first turn-on and polled only while on; the
  plugin sits in the `syncPlugins` call without `deps`; the row is saved, restored, reset and kept by
  the prune like the others, with no code of its own.
- **Failure:** until a server has the data, the legend says the plumes couldn't be loaded and the rest
  of the map works as before.

## Approaches considered

- **One shared popup (chosen).** Placement, focus and closing stay in one place.
- **A second popup for plumes, beside EV's.** Leaves EV's code alone, but copies the hard parts and
  needs extra code so that opening one closes the other.
- **map-sdk's pinned card.** Ruled out: it is one setting for the whole map, so it would change every
  layer.
