# Saved map settings

_2026-12-15. Status: approved by the user, 2026-12-15._

## Why

People who come back to the map set it up again on every visit: they turn Fire & Smoke back on,
switch the pollutant, hide a monitor type. The user wants the map's settings to survive a page
reload, on sjvair.com and in the mobile app, which both run monitor-map.

## What gets saved (decided with the user)

- **The options toolbar's settings, and only those:** the pollutant (including None), the monitor
  types, Inactive, Inside, Collocation, the layers (Fire & Smoke, EV Chargers and its levels,
  Weather Stations and its reading), Wind, Marker Clusters, the basemap and theme.
- **Only what the person changed** (approach B below). A key the person set is saved with its
  value; anything they never touched follows the current defaults. So a person who switched the
  pollutant keeps their choice ("that's on them", the user); one who didn't gets the server's
  seasonal default.
- **Not the map position or zoom.** The map always opens on the San Joaquin Valley view.
- **Reset Map Options clears what's saved** for the current person, and puts the defaults back.
- **Per person, per device.** Signed out has one entry; each signed-in user has their own, keyed
  by a hash of `USER.id` (not the email). Nothing syncs between devices.

## Goals, non-goals, anti-goals

- Goals: safe (bad or missing storage never stops the map), efficient (one small synchronous
  read at start, one small write per change), easy for hosts (one option in
  `configureMonitorMap`).
- Non-goals: the camera; settings in the URL for sharing a view; syncing a signed-in user's
  settings through their account; following changes made in another tab.
- Anti-goals: a host that doesn't turn saving on behaves in any way differently from today; the
  defaults flash before the saved settings apply; a saved value from an older version breaks the
  map or a toolbar row.

## Approaches considered

- **A. Save every setting** on each change. Simple, but saved values never pick up later
  defaults: a new option or a changed default never reaches anyone who saved before, and the
  saved pollutant always beats the season, even for people who never chose one.
- **B. Save only the keys the person changed** (picked by the user). New options and changed
  defaults reach everyone who didn't touch them; Reset just empties the list.
- One stored entry per setting was dropped: more writes and a version per entry, for nothing.
- **Where it lives: monitor-map, not map-sdk** (the user agreed after discussion). Only
  monitor-map would use it: the dashboard's Map widget already saves its options per tile in the
  workspace, with undo. Most of the work goes through monitor-map's own wiring (pollutant,
  basemap, weather reading), so a map-sdk version would need a toolbar hook plus ways for the
  host to plug those in. Keeping it here adds no map-sdk API or message keys. If another host
  later wants saving on a device, the part that drops stale values can move to map-sdk
  (recorded in `DEFERRED.md`).

## Design

### Turning it on

`configureMonitorMap` takes a new optional field:

```ts
interface MonitorMapConfig {
	maptilerKey: string;
	nrelKey: string;
	/** Save the toolbar's settings between visits. Off when left out. */
	savedSettings?: { storage?: SettingsStorage } | boolean;
}

/** The part of `Storage` the map uses. Synchronous: the saved settings apply before the first draw. */
interface SettingsStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}
```

- `true` or `{}` uses `localStorage`; reaching it is wrapped (it can throw in Safari's private
  mode or when storage is off), and no storage means the feature is off for that page load.
- A host can pass its own storage. It must answer synchronously; a host whose storage is
  asynchronous loads it into memory first and hands over an object over that copy.
- `src/App.svelte` (the sjvair.com widget) turns it on. Library hosts get it only by asking, so
  the mobile app pinned at `5.0.0`, or any host upgrading without the option, behaves as today.
- `SettingsStorage` is exported from `.` and `./core` as a type. `./core` stays free of the map
  engine; `tests/bundle/check-bundle.mjs`'s list of `./core` exports doesn't change (types don't
  appear at runtime).

### Keys and the stored entry

- Keys: `sjvair-map:settings:anon` and `sjvair-map:settings:user:<hash>`. The `sjvair-map:` prefix
  can't collide with the dashboard's `sjvair-workspace:` keys on the shared sjvair.com origin.
- `<hash>`: a short synchronous non-cryptographic hash (such as cyrb53, in hex) of `String(USER.id)`.
  It keeps the id from being readable in storage; it is not secret (ids are short and could be
  brute-forced), and the docs say so. Signed in means `is_authenticated` is true and `id` is a
  non-empty string or number; otherwise the anonymous key is used.
- `monitor-map`'s `HostUser` now also reads `id`. sjvair.com's page and the mobile app's
  `USER` both carry a string `id` today. The `user.svelte.ts` doc comment, `CLAUDE.md` and
  `README.md`'s "Who is logged in" (which says the map reads two fields) list it, and the README
  documents `savedSettings` for hosts.
- The entry: `{ "v": 1, "values": { "<key>": <boolean | string>, ... } }`. Only keys the person
  changed are in `values`.

### Reading and applying (no flash of defaults)

- Read once when the layout first mounts with saving on, and again whenever the current person's
  key changes (below). A remount of the layout in the same page keeps what's in `mapOptions` and
  doesn't re-read.
- Saved values go into `mapOptions` **before** `initMapOptions` runs. `initMapOptions` never
  overwrites, so defaults fill only what wasn't saved, and the monitor types' defaults that arrive
  with the metadata don't overwrite saved type keys.
- **Pollutant:** the `?pollutant=` URL parameter wins over the saved one (a link is someone sending
  a view; on a reload the URL already carries the last choice). The map writes the parameter on
  every visit, so a bookmark or a history entry carries one too and opens on that pollutant. That
  is kept: the address says what it shows, and sjvair.com's own links to the map carry no
  `?pollutant=` (checked 2026-12-15). _(Builder's call, after the review.)_ Without it, a saved `"pm25"` or
  `"o3"` is passed to `monitorsManager.init()`, and if the manager is already initialized (a host
  preloaded it) it is set with `setPollutant`. A saved `"none"` turns monitors off before the
  layout's effects first run, exactly as `?pollutant=none` does today.
- **Basemap:** `bindBasemap` shows the saved basemap through `map.basemap.select` (which resolves
  an id from an older MapTiler version) instead of the default. A fallback (a style failing to load)
  updates `mapOptions` as today and is not saved.
- **Weather reading:** a saved `weatherStations:reading` is passed to the store's `setReading`.

### Saving

- `applyOptionChange` gains the step: each key in `changed` is written into the entry with its new
  value, and the entry is written once per change. The pollutant is saved as the selection
  (`pm25`, `o3` or `none`).
- Only the person's own actions save: a basemap fallback, the defaults filling in, a URL-driven
  pollutant change, or applying a saved entry write nothing. (A URL `?pollutant=` the person
  arrived with is theirs to keep only once they change it in the toolbar.)
- A write that throws (quota, storage off) is ignored: the setting works, it just won't survive the
  reload.

### Reset

- monitor-map turns map-sdk's Reset row off (`settingsGroup(map, { reset: false })`) and adds its own
  `action` row in the same place, with map-sdk's label (`map.messages("mapsdk_options_reset")`)
  and the same icon. Its `onclick` removes the current person's entry and puts `preset.defaults`
  back over the values through the same path as any other change, without saving it. map-sdk
  doesn't export `applyReset` or `choiceFor`, so monitor-map has its own few lines for both (not
  map-sdk's internals). map-sdk's reset row reaches the host as an ordinary multi-key change, so monitor-map couldn't
  otherwise tell it apart.
- Before the metadata loads, the defaults have no pollutant (`toolbar-groups.ts`), so Reset then
  leaves the pollutant as it is, as today, but still clears what's saved.
- map-sdk's `DEFERRED.md` ("Toolbar edge cases") notes a Reset can write pollutant `"none"` for a
  host with no pollutants and no None row. Saving doesn't make that worse here: monitor-map has a
  None row, Reset saves nothing, and a saved `"none"` only comes from the person choosing None.

### Dropping saved values that no longer fit

- On reading: an entry that isn't JSON, has another `v`, or whose `values` isn't an object of
  booleans and strings is ignored (the map starts from defaults). It's not deleted; the next change
  replaces it.
- Once the metadata has loaded, each saved key is checked. _(Builder's call, after the review.)_
  - **Whether a key still exists** is decided by `preset.defaults`, not by the rows on show. Which
    rows map-sdk builds depends on the pollutant: Collocation exists only under PM2.5, and type rows
    are filtered by what each type reports. Checking against the rows would delete a saved
    `collocationSites` or a PM-only type whenever the pollutant is O3 or None.
  - **Whether a value is allowed** is checked against its row only where that row is built now: a
    checkbox must be a boolean, a choice must be offered. The basemap is checked with
    `basemap.resolve`, not the choice list.
  - **The pollutant is checked for shape only:** `pm25`, `o3` or `none` is kept, anything else is
    dropped. It isn't checked against the pollutant row's choices: a metadata answer that leaves a
    pollutant out once would drop the saved one for good, and the monitors store already falls
    back to the server's default for a pollutant it doesn't list. _(Builder's call, after the
    final review, 2026-12-15.)_
  - Dropped keys go back to their default, and the cleaned entry is written back.
- Before the metadata, keys the toolbar doesn't know yet (monitor types) are kept, not dropped.

### Signing in and out

- The current key follows `currentUser()`, which `monitorMapUserChanged()` already makes reactive.
- **First sign-in on a device** (no entry under that user's key): the user's entry starts as a copy of
  the anonymous entry, so signing in doesn't reset their map. _(Confirmed by the user,
  2026-12-15.)_
- **Switching person while the map is open:** the map switches to that person's settings straight
  away: the keys of the old entry go back to their defaults, then the new entry applies.
  _(Confirmed by the user, 2026-12-15. The mobile app is the host that switches users with the
  map open.)_
- **The new person's saved pollutant applies on a switch, even with `?pollutant=` in the URL.**
  The map mirrors its pollutant into the URL all the time, so by then the parameter isn't a
  deliberate choice; it decides only what the page opens with. _(The user's decision, 2026-12-15.)_
- Signing out keeps the user's entry, for their next sign-in on that device.

## Constraints

- Additive only: no change in behavior without `savedSettings`. No map-sdk change, no new message
  keys. `@sjvair/monitor-map` `5.2.0` (a minor: a new option), bumped in the feature PR; release
  notes in its GitHub release. No beta: it's released once the work is done, with the user's yes,
  and fixes found later are patch releases (the user, 2026-12-15).
- Storage failures never stop the map or show an error.

## Left to the builder

- The module layout (a `src/lib/settings/` folder is suggested), the hash function, how the row
  check walks the toolbar's rows (it can use map-sdk's row types and `choiceFor`), and how the specs
  are split across Vitest's projects.
- Tests cover: no saving without the option; saved values apply before the defaults and survive
  the metadata; URL beats saved pollutant; Reset clears; a stale key or value is dropped after the
  metadata; bad JSON, another version, and storage that throws on read or write; the anonymous
  and per-user keys; first sign-in copy; switching person live.

## Recorded for later (`DEFERRED.md`, in the feature PR)

- Moving the stale-value check (or all of it) into map-sdk, if another host wants device saving.
- Settings in the URL, for sharing an exact view. This design doesn't rule it out: the URL would
  win over saved settings, as `?pollutant=` does.
- Syncing a signed-in user's settings through their account on the server.
- Following changes made in another tab (the `storage` event).
- Saving the camera.
