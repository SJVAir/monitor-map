# Deferred work

monitor-map's register of work that was deferred or ruled out on purpose. Add an entry in the same
change that defers something. Each entry has a date, why it was deferred, and what should trigger
revisiting it. Entries leave only by being done, or dropped by the user. Search this file for due
triggers before starting work.

Entries up to 2026-11-25 were kept in data-dashboard's `DEFERRED.md` and moved here on 2026-12-14.

## Open

- **No spec covers `MapShell`'s use of `escapesMap`.** _Deferred 2026-12-24 (methane plumes, final
  review)._ The function has specs, but the listener around it (the capture phase, which puts it ahead
  of sv-router) was only checked in a real browser. **Why deferred:** the listener didn't change, and
  a spec would have to load another page. **Revisit when** that listener changes.
- **A plain in-app link on iOS is left to the router.** _Deferred 2026-12-24 (methane plumes, final
  review)._ `escapesMap` acts only on http(s) addresses, and the iOS app's pages are at
  `capacitor://localhost` (confirmed in the simulator, 2026-12-24 and 2026-12-27), so a plain link there no longer reloads the app as
  Android's does. **Why deferred:** the mobile app has no such links. **Revisit if** a Capacitor host
  adds plain links to its own pages.

- **A saved basemap that MapTiler has removed stays saved.** _Deferred 2026-12-29 (5.5.2, the user)._
  The map and the toolbar show the default one, but the entry keeps the old id, so each opening asks
  for it and falls back again. **Why deferred:** it costs one failed request, and replacing the entry
  would lose the person's choice if the 404 was temporary. **Revisit when** MapTiler retires a basemap
  the map offers.

- **The "Couldn't load the map." message covers part of the open legend's header.** _Deferred
  2026-12-29 (the user), from the mobile app's iOS test of 5.5.2._ `MapShell` centers the message in
  the map with no allowance for the legend, so on a phone it can sit on the legend's collapse arrow.
  **Why deferred:** it shows only while the map has no basemap, and Try again clears it. **Fix with**
  the next change to the map's loading or its legend.
- **A basemap that failed to load offline stays saved after the menu goes back to the old one.**
  _Deferred 2026-12-29 (the user), from the mobile app's iOS test of 5.5.2._ Choose Dark offline: the
  menu returns to Default, but tapping Default does nothing, because it is already selected (map-sdk's
  `OptionRows` is a radio list). The entry keeps Dark, and the next launch tries it again. Not saving
  a fallback is deliberate (saved settings spec, 2026-12-15). **Why deferred:** it's rare, and Try
  again loads the old basemap. **Fix with** the next change to the map's loading or saved settings.
- **Fires and Smoke stay unavailable after the map was opened offline.** _Deferred 2026-12-29 (the
  user), from the mobile app's iOS test of 5.5.2._ The main Try again reloads the monitors and the
  basemap, but not these two: map-sdk loads them once, with no polling, so they wait for their own Try
  again in the legend (still unavailable after 3 minutes online). It could retry them too.
  **Why deferred:** the legend says so and offers the way out. **Fix with** the two entries above.

- **Saving an alert that never gets an answer shows nothing.** _Deferred 2026-12-27 (5.5.1, the
  user)._ A save that fails says so, but one that hangs leaves the alert menu waiting. **Why
  deferred:** the server may have accepted it, so a time limit can't say it failed; it would have to
  say the save couldn't be confirmed, and load the real state again. **Revisit when** the
  subscription control changes, or someone reports it.

- **Wind logs WebGL errors.** _Deferred 2026-12-24 (methane plumes, the user)._ Turning Wind on logs
  "glTexSubImage2DRobustANGLE: Offset overflows texture dimensions", "glTexImage2DRobustANGLE: Texture
  is immutable" and "glCopyTexSubImage2D: Offset overflows texture dimensions", over and over, in the
  iOS 26.5 simulator and in desktop Chromium. The wind still draws. The likely source is the particle
  layer of `@maptiler/weather` 4.0.1, which copies textures as it runs; that isn't proven.
  **Why deferred:** nothing looks wrong, a fix would mean patching their library, and its 5.0.0 needs
  `@maptiler/sdk` 5 while map-sdk is on 4.2. **Revisit when** map-sdk moves to MapTiler SDK 5, or wind
  stops drawing somewhere.

- **The EV carry-over saves both levels, even a `false` that equals today's default.** _Deferred
  2026-12-17 (map-sdk 1.5.0 adoption, final review)._ `carrySaved` (`src/lib/settings/carry.ts`)
  turns a 5.3 entry's `evStations` into `ev:lvl2` and `ev:lvl3` and writes both, so a person who
  never turned EV on keeps an explicit "off" rather than following the default. **Why deferred:**
  no effect while both levels default to off. **Revisit when** the EV levels' defaults change:
  write a level only when it differs from the default.

- **The stale-value check, or all of saving, still lives in monitor-map.** _Deferred 2026-12-15
  (saved settings)._ Dropping saved keys the toolbar no longer offers is monitor-map's code, and
  it could be map-sdk's. **Why deferred:** only monitor-map saves settings today. **Revisit when**
  another host wants device saving.
- **Settings aren't in the URL, so a view can't be shared.** _Deferred 2026-12-15 (saved
  settings)._ **Why deferred:** nobody asked, and the URL already wins over saved settings, so it
  can be added without changing them. **Revisit when** users ask to share a view.
- **A signed-in user's settings aren't synced through their account.** _Deferred 2026-12-15 (saved
  settings)._ They stay on the device. **Why deferred:** it needs an API for it. **Revisit when**
  users ask for their settings on another device.
- **A change made in another tab isn't followed.** _Deferred 2026-12-15 (saved settings)._ A tab
  reads storage when it opens, and its own changes overwrite the entry. **Why deferred:** it is
  rare and harmless. **Revisit if** someone reports two tabs disagreeing.
- **The camera isn't saved.** _Deferred 2026-12-15 (the user)._ The map always opens on the
  Valley. **Why deferred:** the user wants that. **Revisit if** the user asks.
- **A side panel for weather stations, with every reading and a chart.** _Deferred 2026-12-14
  (weather stations design)._ A station shows map-sdk's tooltip on hover and on a tap; there is no
  card (`MapView`'s card is one setting for the whole map, and monitor-map has it off) and no
  panel. **Why deferred:** a bigger piece; the tooltip covers the first version. **Revisit when**
  users ask for station history, or the dashboard adopts the layer.
- **No spec checks that subscribing sends the new user's token after a user switch.** _Deferred
  2026-11-09 (#131, #132 final review)._ The specs mock `getApiToken` with a fixed value.
  **Why deferred:** the panel remounts the subscription control when the token changes
  (`{#key getApiToken()}` in `MonitorDetailPanel.svelte`), and the control reads the token when it
  saves. **Revisit if** the subscribe path changes, or a host reports a subscription on the wrong
  account.
- **Switching between two users without an `api_token` doesn't remount the subscription control.**
  _Deferred 2026-11-09 (#131, #132 final review)._ The control is keyed on the token, and neither
  user has one, so it keeps showing the first user's subscription. **Why deferred:** it takes two
  cookie-only users switching without a page load. **Revisit if** the mobile app, or any host that
  switches users in place, signs them in without a token.
- **Upgrading `@sveltejs/package` to version 3.** _Deferred 2026-10-05 (the user)._ Version 3 drops
  the built-in `$lib` alias. `build:lib` still succeeds, but leaves `$lib/...` imports in `dist/lib`,
  which breaks every host. Adding `alias: { $lib: "src/lib" }` to `svelte.config.js` fixed it in a
  trial, with the same output as version 2. **Why deferred:** nothing needs version 3 yet. **Revisit
  with** the next round of dependency updates, and compare `dist/lib` before and after.
- **Restyling to SJVAir's shared palette.** _Deferred 2026-11-03 (the dashboard's design pass)._ The
  dashboard's color tokens are meant for every SJVAir app. **Why deferred:** the dashboard was to
  prove the look first. **Due a decision:** the dashboard launched on 2026-11-25. It changes the live
  map's look, so it needs its own approved plan.
- **Translations.** _Deferred 2026-09-24._ monitor-map's own text is English only, with no message
  files. map-sdk's text can already be translated through its `messages`. **Why deferred:** nobody is
  available to translate yet. **Revisit when** SJVAir has translators or funding for Spanish, Filipino
  and Hmong.

## Decided against

- **Moving wind into map-sdk.** _Decided 2026-11-04 (the user)._ The wind layer uses
  `@maptiler/weather`, which is proprietary (only for use with an active MapTiler account), so
  map-sdk can't depend on it. monitor-map adds it as its own custom layer
  (`src/lib/wind/wind-plugin.ts`). **Reopen if** wind moves to an open data source; map-sdk's
  `DEFERRED.md` has that idea ("Wind from open data").
- **Setting the SDK's page-wide defaults with `setRequestDefaults`.** _Ruled out 2026-10-21 (SDK 4.7
  design)._ monitor-map passes request options on each call, because it runs inside host apps that
  own those settings. **Reopen if** a host needs monitor-map to set a header the host can't set
  itself.
- **EV chargers in three border ZIPs: Galt (95632), Isleton (95641) and Discovery Bay (94505).**
  _Ruled out 2026-11-07._ Each has some land in San Joaquin County (30.6%, 3.4% and 0.1%), but their
  chargers sit mostly outside the county, and there's no rule for which border ZIPs to include. See
  the comment on `EV_ZIP_CODES` in `src/lib/ev-stations/zip-codes.ts`. **Reopen if** users ask for
  chargers just over the county line, or a rule is set, such as a minimum share of land.
- **A ring around the selected monitor.** _Closed 2026-11-25 (the user)._ The selected monitor is drawn
  1.3 times larger instead, as in 4.3. One inside a cluster bubble shows no mark. This isn't a bug.
