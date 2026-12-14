# Deferred work

monitor-map's register of work that was deferred or ruled out on purpose. Add an entry in the same
change that defers something. Each entry has a date, why it was deferred, and what should trigger
revisiting it. Entries leave only by being done, or dropped by the user. Search this file for due
triggers before starting work.

Entries up to 2026-11-25 were kept in data-dashboard's `DEFERRED.md` and moved here on 2026-12-14.

## Open

- **The "paints the narrow options panel above the legend" spec fails at times in WebKit.** _Found
  2026-11-25 (#146); corrected 2026-12-14._ In `tests/browser/legend-stacking.test.ts`. CI's `webkit`
  job failed on it three times in a row on #146, then passed on the fourth attempt. It passed first
  time on #144 and #145. Each failure was the same: the open panel and the legend didn't overlap
  before the poll at line 89 ran out. The cause isn't known. The spec doesn't park the pointer, and
  the toolbar measures itself a frame late, so check those first. **Why deferred:** Chromium passes,
  and it didn't block 5.0.0. **Revisit now:** the job runs on every PR into `main`, so it can hold
  up any change.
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
