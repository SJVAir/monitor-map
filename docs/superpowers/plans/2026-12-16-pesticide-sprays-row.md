# Pesticide Sprays Row (monitor-map 5.3.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** monitor-map's Layers gets map-sdk's Pesticide Sprays row and layer, with Layers ordered Fire & Smoke, Pesticide Sprays, Weather Stations, EV Chargers; released as 5.3.0 on map-sdk 1.4.0.

**Architecture:** The spray notices store joins `stores.svelte.ts`; the plugin joins `DRAW_ORDER` under the monitors and the clustered `syncPlugins` call; the row joins `buildToolbar`. The store loads on first turn-on and refreshes only while the row is on, through the weather stations helpers, generalized.

**Tech Stack:** Svelte 5, `@sjvair/map-sdk` 1.4.0 (packed locally until released), `@lucide/svelte` ^1.75.0, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-pesticide-sprays-row-design.md`, and map-sdk's `docs/superpowers/specs/2026-12-16-spray-notices-layer-design.md`. Runs after map-sdk's plan (`../map-sdk/.worktrees/spray-notices/docs/superpowers/plans/2026-12-16-spray-notices-layer.md`) is built.

## Global Constraints

- Work in `/home/alex/workspace/sjvair/monitor-map/.worktrees/pesticide-sprays`, branch `feature/pesticide-sprays`. Never touch the main checkout, its `compare-5.0*` items or `.worktrees/5.0-design`.
- Until map-sdk 1.4.0 is published: `MAP_SDK_DIR=/home/alex/workspace/sjvair/map-sdk/.worktrees/spray-notices npm run map-sdk:pack` (the default packs map-sdk's main checkout, which lacks the preset), then `npm install --no-save ./vendor/<tarball>` and `rm -rf node_modules/.vite` (`docs/working-notes.md`). `package.json` and the lockfile keep `"@sjvair/map-sdk": "1.2.0"` until the release exists; then pin `1.4.0` exactly. Never commit `vendor/`.
- `npm ls @maptiler/sdk svelte @sjvair/sdk` shows one copy each.
- Values key `sprayNotices`, plugin key `spray-notices`, layer label `"Pesticide sprays"`.
- Row icon: `PaintGunIcon` from `@lucide/svelte/icons/paint-gun`, `size={18} color="#708090"` like the other Layers icons.
- A merge to `main` reaches production; every merge and release needs the user's yes. Commits carry no AI attribution.

## Review Focus

- **A saved setting from 5.2 with no `sprayNotices` key:** the row opens off, nothing pruned or reset. Task 3 (saved-settings spec case).
- **Turning the row on and off quickly before the first load ends:** one fetch, no refresh while off. Task 2 (`init-when-wanted` spec with the new store).
- **Clusters setting toggled with the layer on:** the layer is rebuilt with or without clusters and stays under the monitors. Task 2 (`sync-plugins` / draw-order case).
- **The panel open on desktop and on a phone:** the badge card stays inside the map box (map-sdk places it; checked by eye in Task 4).
- **Other Lucide icons after the upgrade:** the 12 icons look the same in the toolbar and panel. Task 1, by eye on the dev server.

---

### Task 1: Lucide upgrade and the packed map-sdk

**Files:**
- Modify: `package.json` (`"@lucide/svelte": "^1.75.0"`), `package-lock.json`

- [ ] **Step 1:** `npm install @lucide/svelte@^1.75.0` (resolves the latest 1.x, 1.93.0 or newer). `ls node_modules/@lucide/svelte/dist/icons/paint-gun.svelte` exists.
- [ ] **Step 2:** `npm run check && npm test`. Expected: pass, unchanged.
- [ ] **Step 3:** Pack and install map-sdk's branch with `--no-save` (Global Constraints). `node -p "require('@sjvair/map-sdk/package.json').version"` prints `1.4.0`.
- [ ] **Step 4:** With the local stack up, `npm run dev`, look at the toolbar, search, panel bell and close icons; then stop the dev server. Use the user's running server on 5173 if there is one; never kill it.
- [ ] **Step 5: Commit** `chore: @lucide/svelte ^1.75.0 for the paint gun icon` (package files only).

### Task 2: Store, plugin and draw order

**Files:**
- Modify: `src/lib/stores.svelte.ts`, `src/lib/options/plugin-order.ts`, `src/lib/MonitorMapLayout.svelte`, `src/lib/weather-stations/init-when-wanted.svelte.ts` (move to `src/lib/map/init-when-wanted.svelte.ts`, update imports)
- Create: `src/lib/spray-notices/spray-notices-plugin.ts`
- Test: `tests/options/plugin-order.test.ts` (or where `DRAW_ORDER` is tested), `tests/client/init-when-wanted.test.ts`, `tests/client/sync-plugins.test.ts`

**Interfaces:**
- Consumes: map-sdk `createSprayNoticesStore`, `sprayNoticesPlugin`, `SprayNoticeGroupProperties`, `SprayNoticesMeta`.
- Produces: `sprayNoticesStore` (in `stores.svelte.ts`); `mapSprayNoticesPlugin(store: SprayNoticesStore, clustered: boolean): MapPlugin` (map-sdk's `sprayNoticesPlugin({ id, source, meta, layerLabel, cluster })`); `DRAW_ORDER` = `wind, hms-smoke, hms-fire, spray-notices, collocation-sites, monitors, weather-stations, ev-l2, ev-l3`; `initWhenWanted(store: { init(): Promise<void> }, isOn: () => boolean, name: string)` (the log names the layer) and `pollWhenWanted(store: { resumeAutoUpdate(): void; pauseAutoUpdate(): void }, isOn)`.

- [ ] **Step 1: Write the failing tests:** `DRAW_ORDER` equals the list above; `wantedPlugins({ sprayNotices: true }, …)` contains `spray-notices` and not when false; `beforeId("spray-notices", {monitors})` is `monitors`; `initWhenWanted` with a store whose `init` rejects logs `"Pesticide sprays failed to load:"`.
- [ ] **Step 2: Run** `npx vitest run tests/options tests/client/init-when-wanted.test.ts`. Expected: new cases fail.
- [ ] **Step 3: Implement:** the store; `mapSprayNoticesPlugin` with `id: "spray-notices"`, `layerLabel: "Pesticide sprays"`, `meta: () => store.meta`, `cluster: clustered`; in `MonitorMapLayout`, `"spray-notices"` in the `syncPlugins` call whose `deps` read `clustered`; `initWhenWanted`/`pollWhenWanted` on `mapOptions.sprayNotices === true`; `sprayNoticesStore.pauseAutoUpdate()` on destroy beside the weather store's.
- [ ] **Step 4: Run** the specs, `npm run check`, `npm run test:bundle` (`./core` unchanged). Expected: pass.
- [ ] **Step 5: Commit** `feat: spray notices layer under the monitors`

### Task 3: The row in Layers

**Files:**
- Modify: `src/lib/options/toolbar-groups.ts`, `src/lib/options/monitor-map-toolbar.svelte.ts`, `src/lib/MonitorMapLayout.svelte` (icon snippet), `tests/browser/ToolbarHarness.svelte`
- Test: `tests/options/toolbar-groups.test.ts`, `tests/browser/options-toolbar.test.ts`, `tests/browser/saved-settings.test.ts`, `tests/browser/toolbar-defaults.test.ts`

**Interfaces:**
- `ToolbarIcons.sprayNotices: OptionIcon`; `buildToolbar` input `sprayNotices: { row: OptionCheckbox; defaults: OptionValues }`, from `sprayNoticesOptions(map, { icons: { row: icons.sprayNotices } })` called inside the toolbar's `$derived` (map-sdk 1.4.0's final signature: labels through `map.messages`, no help text).

- [ ] **Step 1: Write the failing tests:** Layers row ids in order `fireAndSmoke`, `sprayNotices`, `weatherStations`, `evStations`; defaults include `sprayNotices: false`; in the browser harness the row is labelled "Pesticide Sprays", toggling it sets `sprayNotices` true, Reset turns it off; a saved 5.2 entry without the key opens with the row off and keeps its other values.
- [ ] **Step 2: Run** `npx vitest run tests/options/toolbar-groups.test.ts` and `npx vitest run --project browser tests/browser/options-toolbar.test.ts tests/browser/saved-settings.test.ts tests/browser/toolbar-defaults.test.ts`. Expected: new cases fail.
- [ ] **Step 3: Implement**, with the `PaintGunIcon` snippet.
- [ ] **Step 4: Run** the same specs. Expected: pass.
- [ ] **Step 5: Commit** `feat: Pesticide Sprays row; EV Chargers moves last in Layers`

### Task 4: Docs, checks, release prep

**Files:**
- Modify: `CLAUDE.md` (stores, draw order, Layers), `docs/working-notes.md`, `README.md` only if a host sees a change (it doesn't: no new export), `package.json` version `5.3.0`

- [ ] **Step 1:** On the dev server against the local stack: turn the row on, see badges, hover one, tap one in phone emulation with the panel open; Clusters on and off. Stop the server.
- [ ] **Step 2:** Full checks once: `npm run check && npm run lint && npm test && npm run test:bundle`; `npx eslint .` if Prettier stops on untracked files. Report the output.
- [ ] **Step 3:** After map-sdk 1.4.0 is published (user's yes): `npm install @sjvair/map-sdk@1.4.0 --save-exact`, `npm ls @maptiler/sdk svelte @sjvair/sdk`, rerun Step 2.
- [ ] **Step 4: Commit** `chore: 5.3.0 on @sjvair/map-sdk 1.4.0`, push the branch, open the PR, wait for CI (check and webkit) to finish and pass. The merge and the release each need the user's yes.
