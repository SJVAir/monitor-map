# @sjvair/monitor-map

SJVAir's interactive air quality monitor map, built with Svelte 5, Vite and
`@sjvair/map-sdk`. It ships two ways:

- **A code-split widget** (`npm run build`), embedded via a `<div id="SJVAirMonitorMap">`
  in a Django template on sjvair.com.
- **A component library** (`npm run build:lib`, published to npm as
  `@sjvair/monitor-map`), imported by the `sjvair-mobile` Capacitor app.

## Installation

```bash
npm install @sjvair/monitor-map "@sjvair/sdk@npm:@jsr/sjvair__sdk@^5.6.0"
```

`@sjvair/sdk` (`^5.6.0`) is a peer dependency, so the host and the map share one copy and the host's
`setOrigin` covers both. It is published on JSR, so the host's `.npmrc` needs
`@jsr:registry=https://npm.jsr.io` (and `allow-remote=root` on npm 12). `@sjvair/map-sdk` and
`@maptiler/sdk` are ordinary dependencies.

## Keys

The library reads no keys. Call `configureMonitorMap` once at startup, before the map or the EV
layer is used:

```ts
import { configureMonitorMap } from "@sjvair/monitor-map/core";

configureMonitorMap({ maptilerKey: "...", nrelKey: "..." });
```

## Usage

### Full-page map, via `sv-router`

The default integration path mounts a complete map (monitors, collocation sites,
wind, HMS smoke/fire, methane plumes, pesticide sprays, weather stations, EV stations) as a route in a host app that
uses `sv-router`:

```ts
// router.ts
import { createRouter } from "sv-router";
import { monitorMapRoutes } from "@sjvair/monitor-map";

export const { route, navigate, p, isActive, Router } = createRouter({
	"/my-map": monitorMapRoutes
	// ...the host app's own routes
});
```

```svelte
<!-- app root -->
<script>
	import { provideMonitorMapRouter } from "@sjvair/monitor-map";
	import { route, navigate, p, isActive, Router } from "./router";

	provideMonitorMapRouter({ route, navigate, p, isActive, basePath: "/my-map" });
</script>

<Router />
```

This is what the sjvair.com widget uses, via `MonitorMapLayout` (the thin wrapper
`monitorMapRoutes` points to). `sjvair-mobile` mounts the same route tree through the
subpath entries described next, so the map stays off its startup path.

### Methane plumes

The Methane Plumes row in Layers (off when the map opens) shows Carbon Mapper's methane sources.

- **Server:** they need sjvair.com #377. Until the server has it, the legend says the plumes couldn't
  be loaded, and the rest of the map works as usual.
- **Images:** the image server allows only `https://www.sjvair.com` and `https://sjvair.com`. On any
  other origin each source is a dot. A Capacitor app needs native HTTP (`CapacitorHttp`), which isn't
  bound by origins.

### Keeping the map off a host app's startup path

The package root re-exports everything, and its `monitorMapRoutes` imports the map layout
eagerly, so referencing it in a router puts maplibre (about 2 MB) in the startup bundle. A
host whose first screen is not the map uses the two subpath entries instead:

```ts
// router.ts
import { createRouter } from "sv-router";
import { monitorMapRoutes } from "@sjvair/monitor-map/routes";

export const { route, navigate, p, isActive, Router } = createRouter({
	"/my-map": monitorMapRoutes
});
```

```svelte
<!-- app root -->
<script>
	import { provideMonitorMapRouter } from "@sjvair/monitor-map/core";
	import { route, navigate, p, isActive, Router } from "./router";

	provideMonitorMapRouter({ route, navigate, p, isActive, basePath: "/my-map" });
</script>

<Router />
```

- `@sjvair/monitor-map/core` exports the router context (`provideMonitorMapRouter`,
  `useMonitorMapRouter`, `ROUTER_KEY`, `MonitorMapRouterApi`) and `monitorsManager`, with
  no map code behind them.
- `@sjvair/monitor-map/routes` exports a `monitorMapRoutes` with the same route tree, whose
  map layout and monitor panel load on demand. The load screen shows while they do, including
  on a cold deep link into the map, with a retry if a chunk fails to load.

Both entries share their modules with the package root, so `monitorsManager` is the same
instance whichever entry it is imported from.

`monitorsManager.init()` may be called from several places (for example, a background
preload and the map layout): overlapping calls share one set of requests, a failed call can
be retried, and an explicit `"pm25"`/`"o3"` argument wins over a call without one.

`init()` starts the 2-minute polling when it finishes. A background preload that shows no
map should pass `{ autoUpdate: false }` (`monitorsManager.init(undefined, { autoUpdate: false })`);
the map layout starts polling when it mounts. If any call sharing a run wants polling, it
starts.

### The monitor detail panel

`/monitor/:id` under the map's routes opens a panel for that monitor. It loads the monitor
itself, so a link works whatever pollutant the map is showing and needs no `?pollutant=`
parameter: the panel shows the map's pollutant when the monitor reports it and otherwise the
one it does report, saying so. An inactive monitor gets a panel with its past data and a
note that it has no current readings; an unknown id gets "Monitor not found."

#### Who is logged in

The host page tells the map who is logged in through a global `USER` object
(`globalThis.USER`). The map only reads it, and reads three fields:

- `is_authenticated`: when truthy, the panel shows the alerts subscription control.
- `api_token`: sent with subscription requests when it is a non-empty string. Otherwise no
  token is sent and the request relies on the session cookie.
- `id`: hashed into the storage key for saved settings. Read only when `savedSettings` is on.

A host that sets `USER` once, before the map loads, needs nothing else. A host that changes it
while the map is showing (replacing the object or editing a field) calls
`monitorMapUserChanged()` afterwards, from `@sjvair/monitor-map` or `/core`, and an open panel
updates: the control disappears on logout, and appears or reloads on login or a user switch.
Call it from an event handler or an effect, never inside a `$derived`: it writes `$state`.

```ts
import { monitorMapUserChanged } from "@sjvair/monitor-map/core";

globalThis.USER = loggedOutUser;
monitorMapUserChanged();
```

`is_authenticated` and `api_token` stay as described here through 5.0. `id` is read since 5.2,
for the saved-settings key.

### Saved settings

The map can keep what a person sets (the options in the toolbar, the pollutant and the basemap)
and bring it back on the next visit. It is off unless you ask:

```ts
configureMonitorMap({ maptilerKey: "...", nrelKey: "...", savedSettings: true });
// or your own store:
configureMonitorMap({ maptilerKey: "...", nrelKey: "...", savedSettings: { storage } });
```

`true` uses `localStorage`. `storage` is a `SettingsStorage`: `getItem`, `setItem` and
`removeItem`, which must answer synchronously. For an asynchronous store, load it into memory
first and pass the in-memory object.

- **Per person and device.** Settings are stored under `sjvair-map:settings:anon` when nobody is
  logged in and `sjvair-map:settings:user:<hash>` for a signed-in user. The hash comes from
  `USER.id`, so one device keeps a separate set for each person. It keeps the id from being
  readable in storage, but it isn't secret: short ids can be guessed. When the person changes with the
  map open (`monitorMapUserChanged()`), their saved settings apply, including their pollutant.
- **Only what the person changed.** An entry holds every option the person changed, even one
  they set back to its default (Wind on, then off, saves `wind: false`). A saved value no longer
  follows a change to the default. Options the toolbar no longer offers are dropped.
- **Older entries carry over.** In 5.4, Marker Clusters became a switch per layer and EV Chargers
  a dropdown over its two levels. An entry saved by 5.3 or earlier opens as the person left it: its
  one clusters switch sets every layer's, and EV Chargers' switch sets both levels. The entry is
  saved in the new form once the map's metadata loads.
- **The URL decides what the page opens with.** `?pollutant=` wins over a saved pollutant when the
  page loads, and a link saves nothing. Going Back or Forward to another pollutant with the map open
  does save it.
- **Reset clears.** The Reset row in the Settings group puts the defaults back and clears the
  saved settings. A signed-in person's Reset leaves an empty entry, so their signed-out settings
  aren't copied back in.
- **Storage that throws means no saving.** If reading or writing throws, or `localStorage` is
  blocked, the map starts from the defaults and says nothing.

### Cancelling requests

`monitorsManager.init()` takes `{ signal }` (an `AbortSignal`). Aborting rejects that call with
the signal's reason. The run is shared: aborting your signal stops only your wait, and the run
itself is cancelled only when every caller waiting on it has aborted. The panel, chart and
subscription status cancel their own superseded requests; that work resolves quietly.

## Migrating from 4.x

- **Keys:** pass the MapTiler and NREL keys with `configureMonitorMap({ maptilerKey, nrelKey })`
  (from `@sjvair/monitor-map` or `/core`). The library no longer reads them from the build
  environment.
- **`@sjvair/sdk` is a peer dependency** (`^5.6.0` since 5.5): install it in the host.
  `@sjvair/map-sdk` and `@maptiler/sdk` are ordinary dependencies; add neither.
- **Svelte `^5.57.0`:** the `svelte` peer range was `^5.0.0`.
- **`meta` is SDK 5.0's:** `meta.levels` is gone; read `meta.scale`.
- **`/routes`** is unchanged: `monitorMapRoutes` with the map at `/` and a monitor at
  `/monitor/:id`, lazy as before.
- **`/core`** keeps `provideMonitorMapRouter`, `useMonitorMapRouter`, `ROUTER_KEY`,
  `MonitorMapRouterApi` and `monitorsManager` (`init(pollutant?, { autoUpdate?, signal? })`,
  `initialized`, `meta`, `list`), and adds `configureMonitorMap`, `monitorMapConfig` and
  `monitorMapUserChanged`.
- **`USER`:** read as in 4.x (`is_authenticated` and `api_token`). New: a host that changes it
  while the map is showing calls `monitorMapUserChanged()` (see "Who is logged in").
- **Tailwind:** add `@source "../node_modules/@sjvair/map-sdk/dist";` and
  `@import "@sjvair/map-sdk/theme.css";` beside the existing monitor-map `@source`. The host
  defines the theme tokens map-sdk needs (`--background` to `--radius`, plus `--popover` and
  `--accent`).
- **Removed exports:** everything from `.` except `monitorMapRoutes`, the router context,
  `monitorsManager`, `configureMonitorMap` and `monitorMapConfig` (and their types). That includes
  `MapShell`, the options toolbar, the integration classes, `MonitorsDataSource` and the other
  managers.

## Development

```bash
npm run dev          # Start development server
npm run build        # Widget build (vite build, code-split ES modules)
npm run build:lib    # Library build (svelte-package), what gets published to npm
npm run preview      # Preview widget build
npm run check        # Type-check Svelte components
npm run check:watch  # Type-check in watch mode
npm run lint         # Prettier check + ESLint
npm run format       # Auto-format with Prettier
npm test             # Vitest (specs in tests/**)
npm run test:bundle  # build:lib, then check the light entries keep maplibre off the eager path
npm run map-sdk:pack # Optional: pack ../map-sdk into vendor/ to try an unreleased map-sdk
```

`@sjvair/map-sdk` is the published npm version, pinned exactly in `package.json`. To try an
unreleased map-sdk, run `npm run map-sdk:pack`, then `npm install` the tarball path it prints;
do not commit that change.

## Publishing

Publishing to npm (`@sjvair/monitor-map`) happens via GitHub Actions
(`.github/workflows/release-package.yml`) whenever a GitHub Release is published (or the
workflow is triggered manually). The workflow runs `npm test` and `npm run test:bundle`
before publishing. Bump `version` in `package.json` before cutting the release. A version with a
`-` (such as `5.0.0-beta.0`) is published to the `next` dist-tag, not `latest`; mark its GitHub
Release as a pre-release.
