# Working notes

Things that cost time while building monitor-map and that the code doesn't say on its own.
`CLAUDE.md` has the architecture and the binding rules. Add a note here when something would catch
the next person too. map-sdk's `docs/working-notes.md` covers the map library itself.

## Browser specs

- **The toolbar measures itself a frame late.** Wait a few animation frames before asserting that
  it's wide or narrow. A poll for "no options button" passes before the first measurement, whatever
  the code does.
- **Park the pointer in any spec that clicks near the toolbar** (`tests/browser/park-pointer.ts`).
  The real mouse stays where the last click left it, and opens a dropdown drawn under it later.
- **Await `expect.element(locator)` before calling `locator.element()`.** `.element()` is synchronous
  and throws if the menu hasn't opened yet, so a new spec can fail for the wrong reason and look like
  a correct first failure. Check that the first failure is the one you meant.
- **`elementFromPoint` skips inert elements.** Lift `inert` for the check when testing what is
  painted on top, and put it back after.
- **A stand-in for a map popup needs a `.maplibregl-popup-content` child.** MapLibre gives
  `.maplibregl-popup` itself `pointer-events: none`, so a probe passes through it.
- **`ToolbarHarness` shows message keys as labels,** which are wider than the real ones. Pass
  `english` when a spec depends on widths. `options-toolbar.test.ts` relies on the keys.
- **Toolbar triggers sit 1px lower than what's in the toolbar's search slot,** because of their
  group's border. Check that two things share a row by overlap, not by equal tops.
- **`render()`'s queries cover only the render container.** For an element that an action moves
  elsewhere, use page-level queries.
- **Render the real `MapView` with `active={false}`** to test layout without WebGL or a key.
- **Run a new browser spec on its own before its module exists.** One spec file whose import
  doesn't resolve fails fast alone, but run with a second file it hung the browser run for over five
  minutes (2026-12-17).
- **map-sdk's root entry loads only in the browser project** (the map engine's CSS). A unit spec
  for a module that imports from it (`carry-saved.test.ts`, `toolbar-defaults.test.ts`) lives in
  `tests/browser/`.

## WebKit

- **CI's `webkit` job runs the browser specs with `VITEST_BROWSER=webkit`.** If WebKit can't start on
  your machine, run them in the Playwright image that matches the installed version. The repo mount
  already holds `node_modules`; a second mount for it fails.

  ```bash
  podman run --rm --ipc=host --network host -e VITEST_BROWSER=webkit \
    -v "$PWD":/work:Z -w /work mcr.microsoft.com/playwright:v<version>-noble \
    npx vitest run --project browser
  ```

- **Don't run the Chromium and WebKit specs at the same time from one checkout.** The container shares
  the mounted `node_modules/.vite` cache. Run together on 2026-12-27, the Chromium run found no tests
  and failed with "The iframe ... did not become ready within 60000ms"; alone it passed in 7 seconds.
- **Wait for a transition to finish before measuring what it moves.** Under load, WebKit can hold
  a 200ms slide at its start for over a second (the narrow options panel stayed off-screen, failing
  `legend-stacking`). Await `el.getAnimations()`'s `finished` rather than lengthening a poll.
- **Reproduce a CI-only WebKit failure by starving the container:** add `--cpus=0.5` to the
  `podman run` above. `legend-stacking` then failed every run, and passed every run without it.
- **Read counters before the click, not after.** WebKit can finish the chart's resize rebuild before
  the next assertion.
- **WebKit lacks some Chromium DOM APIs.** `Element.moveBefore` broke the monitor chart there
  (#143). Test for the API and keep a fallback.

## Loading and failing

- **The load screen shows once per page load.** `disable()` sets module state and nothing turns it
  back on, so a map opened again in the same page has none. What can fail later needs its own place
  on the map.
- **To fail the basemap in a browser spec,** give `createMap` a style URL of your own and mock
  `fetch` for it (`tests/browser/basemap-failure.test.ts`). The map is real and needs no key.

## Phones and popups

- **In a Playwright phone test, do every step with `tap()`.** One `click()` leaves an emulated mouse
  over a control. Chrome then fires `mouseout` after a later tap, which hides touch-hover bugs.
- **MapLibre's popup focuses its first focusable element when it opens.** If that element is
  off-screen, the map's container scrolls, and earlier position readings are wrong. The map popup
  sets `focusAfterOpen: false` and focuses later with `preventScroll`.
- **A popup with `closeOnClick` can fire `close` twice** when a feature click replaces it in the same
  click. Listen with `once("close")`.
- **On a phone the open legend covers the lower half of the map.** A script that taps a feature there
  taps the legend, and an earlier popup stays open. Fold the legend first.

## Svelte

- **An error thrown in an action while mounting delays other effects.** Svelte stops that flush, so
  effects still waiting run only at the next one. That left the monitor chart loading for up to a
  minute on phones. Reproduce it by opening the panel inside the app, not by loading its URL.
- **Import Lucide icons by subpath, never the barrel.** A `@lucide/svelte` import compiles every icon
  in the test runner, and after Lucide 1.93 a cold run timed out the first test (2026-12-16).
  ESLint's `no-restricted-imports` flags the barrel.

## Testing against an unreleased map-sdk and SDK

- **Install both packed tarballs together, with `--no-save`.** `npm run map-sdk:pack` makes the
  map-sdk tarball; pack the SDK the same way. Then
  `npm install --no-save ./vendor/sjvair-map-sdk-1.1.0.tgz "@sjvair/sdk@file:<path to the SDK tarball>"`
  and `rm -rf node_modules/.vite`. The path to `vendor/` needs the leading `./`, or npm reads it as a
  registry name. `npm ci` and any other `npm install` drop both, so reinstall them afterward.
  `npm ls` marks the SDK "invalid" against the pin. That is expected.
- **Pack map-sdk from a worktree with `MAP_SDK_DIR`.** The default packs map-sdk's main checkout,
  which lacks unreleased work: `MAP_SDK_DIR=<path to the worktree> npm run map-sdk:pack`.
- **Repack map-sdk when its source changes,** or the specs test the old copy.
- **`package.json` and the lockfile stay on the published pins until the releases exist.** CI
  installs from the registry, so a pull request on unreleased versions can't pass until they are
  pinned.
- **Dev builds always call `http://localhost:8000`** (`src/main.ts`). To view against a sjvair.com
  branch served on another port, a Vite `server.proxy` alone does nothing: that call must change
  too. A local, uncommitted Vite config that merges the real one, proxies `/api` to the other port,
  and rewrites that `setOrigin` call to `window.location.origin` does both. Without it the page
  talks to whatever runs on :8000 (e.g. "Weather station data isn't available right now" when that
  server lacks the endpoints).

- **A local server can hold very different data from production.** On 2026-12-27 it had 22 methane
  sources, while production's older methane endpoint listed 727 (that one covers more than the
  `recent/` endpoint the map uses).

## The address and the router

- **sv-router's `route.search` changes only when the router navigates.** `searchParams.set` doesn't
  update it. Read `searchParams` for what the address says now.
- **Reproduce Back with the real router.** `tests/browser/pollutant-url.test.ts` drives it with
  `history.back()`; a mocked router can't show an entry that is added again.
- **During Back, `location` changes at once, and the router's page only after the next one has
  loaded.** Code that writes to the address in between writes to the other page's entry.

- **Only Back and Forward fire `popstate`;** a link or `searchParams.set` doesn't. That is how
  `syncPollutantUrl` tells a step from a link.
- **`popstate` listeners run in the order they were added, even with `capture`.** Seen in Chromium,
  2026-12-29. The router's comes first, and effects can run before the next listener does, so decide
  in a later task (`setTimeout`), when both have run.

## Releases

- **npm can list the old version for several minutes after the publish run succeeds.** The run's
  `+ @sjvair/monitor-map@<version>` line is the early proof. Check `npm view` before another repo
  installs it.

## Saved settings

- **Test storage that throws on access, not only on read and write.** Reaching `localStorage` can
  throw too (blocked cookies), so a getter that throws is its own spec.
- **A spec for behavior another layer already gives passes before the change.** Break that layer
  for a moment and watch the spec fail, or it guards nothing.
- **eslint's `svelte/prefer-svelte-reactivity` flags any `new Set` or `new Map` in a `.svelte.ts`
  file,** even a local one that isn't reactive. Use arrays, or a plain `.ts` module.
- **`ToolbarHarness` reads the props it passes to `createMonitorMapToolbar` once, in `untrack`.**
  `rerender` changes only the ones read through getters (`metaLoaded`, `initialized`).
- **map-sdk's `action` row doesn't go through `OptionsToolbar`'s `onchange`.** The harness's
  `onchanged` spy is how a spec tells monitor-map's Reset from map-sdk's.
- **A pollutant from a link saves nothing; one from Back or Forward with the map open is saved.** So
  the entry isn't always what the map shows, and a remount must not re-read it (`mountSelection`).
- **Select a remount's basemap during setup, not in `onMount`.** MapView creates the GL map in its
  own effect, which runs before the parent's `onMount`, with the style of `basemap.current`; a
  later select loads a second style over the default. Before the GL map is attached, `select` only
  changes `current` (`selectSessionBasemap`).
- **To check blocked storage in a real page, replace `localStorage` before the app's scripts run.**
  Over the DevTools protocol, `Page.addScriptToEvaluateOnNewDocument` with a getter that throws,
  then navigate. Setting it from the console after load tests nothing: the store is already made.
- **A remount reads storage once, for the prune,** but doesn't apply the entry. A spec for "the
  remount keeps the session's state" asserts on what shows with storage that disagrees, not on
  `getItem` never being called.
- **The legend follows a change of its `savedCollapsed` prop, compared with the prop's last value,**
  not with its own state: a `rerender` in a spec (or saving off, where the prop never changes)
  must not undo a click.
- **A monitor type the pollutant doesn't report has no row.** Under Ozone, PurpleAir isn't offered,
  so a browser check that hides a type must pick the pollutant first.

## Weather stations

- **Call `weatherStationsOptions` inside the `$derived` that builds the toolbar.** map-sdk copies the
  labels when the preset is called, so a call made once keeps stale labels.
- **`$state` doesn't compile in a `.test.ts`.** Put rune state in a `.svelte.ts` helper, or use a
  `tests/client/` spec for it.
- **`test:bundle`'s `HEAVY` pattern must not contain `weather`.** The weather stations store's own
  text (`dataset: "weather"`) would match it. `@maptiler/weather` is caught by `maptiler`.

## Comparing with another version

`scripts/compare/compare.mjs` builds a page of paired screenshots. Its header lists the options.

- **`--states a,b,c` retakes only those states.** It isn't in the header. States run in order on one
  page, so include the ones that set them up.
- **Start both sides on the same pollutant.** The default is a server setting that changes by season.
- **`--local` needs a monitor-map dev server,** not a built widget. The script reaches the map through
  Vite's module paths.
- **Read the log for `FAILED` lines,** not only the exit code.
- **When only one side shows a bug, suspect the script first.** Its mouse moves once landed on a
  monitor and left a tooltip open.
- **Close popups before a step that clicks the map.** The script finds features in the map and
  doesn't see what covers them.
- **Keep live values out of the notes** (readings, times, fire power). They're out of date by the
  next run.
- **To keep an old page, copy its image folder and rewrite the paths in the HTML.** Otherwise the
  copy shows the newest screenshots.
- **`npm run lint` stops at Prettier on untracked compare output.** Run `npx eslint .` separately.
