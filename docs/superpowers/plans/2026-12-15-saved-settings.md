# Saved Map Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** monitor-map remembers the options toolbar's settings the person changed, per person and
device, when a host turns it on, and sjvair.com's widget turns it on.

**Architecture:** A new `src/lib/settings/` folder holds the storage wrapper, the key, the stored
entry, the stale-value check and the per-person store. `createMonitorMapToolbar` applies the saved
values before the defaults fill in, saves each change, clears on its own Reset row, prunes once the
metadata loads, and switches entries when the person changes. `MonitorMapLayout` picks the startup
pollutant (URL, then saved) and keeps the saved basemap across remounts.

**Tech Stack:** Svelte 5 runes, TypeScript, `@sjvair/map-sdk` 1.1.1 (unchanged), Vitest (server,
client, browser projects).

**Spec:** `docs/superpowers/specs/2026-12-15-saved-settings-design.md`

## Global Constraints

- Saving is off unless `configureMonitorMap({ ..., savedSettings })` asks for it. With it off, every
  behavior is as in 5.1.1, including the basemap going back to its default on each remount and
  map-sdk's own Reset row.
- Keys: `sjvair-map:settings:anon` and `sjvair-map:settings:user:<hash>`; `<hash>` is cyrb53 of
  `String(USER.id)`, as 14 lowercase hex digits (zero-padded).
- Entry: `{"v":1,"values":{...}}`, values only booleans and strings, only keys the person changed.
- The pollutant is saved as the selection: `"pm25"`, `"o3"` or `"none"`.
- Storage that throws (on access, read or write) never throws out of monitor-map and never logs an
  error the person sees; the map starts from defaults.
- No map-sdk change. No new map-sdk message keys. `./core`'s runtime exports don't change
  (`tests/bundle/check-bundle.mjs` stays as it is).
- Version `5.2.0` in `package.json` and `package-lock.json`, in this branch's PR. No beta.
- No Claude or AI attribution in commits, PRs or docs. Commit messages are plain conventional
  commits with no trailers.
- Tabs, double quotes, no trailing commas, 100 columns; `npm run format` before each commit.

## Review Focus

1. **A monitor type saved off, before the metadata arrives:** the type stays off once the metadata's
   type defaults fill in (initMapOptions must not overwrite it). Test in Task 4.
2. **A host that preloaded the monitors** (`init(..., { autoUpdate: false })` already finished) then
   mounts the map with a saved `"o3"`: the map shows O3. Test in Task 5.
3. **`USER.id` as a number on one page and a string on another** (`7` and `"7"`): the same key.
   Test in Task 1.
4. **An entry whose `values` holds a nested object, `null` or a number:** the whole entry is ignored
   and the map starts from defaults; the next change replaces it. Test in Task 1.
5. **Pruning under O3:** a saved `collocationSites: true` survives the metadata loading while the
   pollutant is O3 (the row isn't built then). Test in Task 3.

---

### Task 1: Storage, key and entry

**Files:**
- Create: `src/lib/settings/storage.ts`, `src/lib/settings/key.ts`, `src/lib/settings/entry.ts`
- Test: `tests/settings/storage.test.ts`, `tests/settings/key.test.ts`, `tests/settings/entry.test.ts`

**Interfaces:**
- Produces:
  - `interface SettingsStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }` (`storage.ts`)
  - `resolveStorage(option: boolean | { storage?: SettingsStorage } | undefined): SettingsStorage | null`: `undefined`/`false` → `null`; a given `storage` → it; otherwise `globalThis.localStorage` reached inside `try` (`null` if it throws or is missing).
  - `readItem(storage, key): string | null`, `writeItem(storage, key, value): void`, `removeItem(storage, key): void`: each swallows exceptions.
  - `ANON_KEY = "sjvair-map:settings:anon"`, `settingsKey(user: { is_authenticated?: unknown; id?: unknown } | undefined): string`, `hashId(id: string): string` (`key.ts`)
  - `type SavedValues = Record<string, boolean | string>`; `parseEntry(raw: string | null): SavedValues | null`; `serializeEntry(values: SavedValues): string` (`entry.ts`)

- [ ] **Step 1: Write the failing tests**

`storage.test.ts`:
- `resolveStorage(undefined)` and `resolveStorage(false)` are `null`.
- `resolveStorage({ storage: s })` is `s`.
- `resolveStorage(true)` is `null` when `globalThis.localStorage`'s getter throws (`Object.defineProperty(globalThis, "localStorage", { get() { throw new DOMException("denied") }, configurable: true })`), and is the object when it doesn't.
- `readItem` returns `null` and `writeItem`/`removeItem` return normally when the storage's methods throw (`new DOMException("quota", "QuotaExceededError")`).

`key.test.ts`:
- `settingsKey(undefined)`, `settingsKey({ is_authenticated: false, id: "7" })` and `settingsKey({ is_authenticated: true, id: "" })` and `settingsKey({ is_authenticated: true })` are `ANON_KEY`.
- `settingsKey({ is_authenticated: true, id: "7" })` equals `settingsKey({ is_authenticated: true, id: 7 })` and matches `/^sjvair-map:settings:user:[0-9a-f]{14}$/`.
- The key doesn't contain the id: `settingsKey({ is_authenticated: true, id: "123456" })` doesn't include `"123456"`.
- Two ids give two keys (`"1"`, `"2"`); `hashId("abc")` is the same on two calls.

`entry.test.ts`:
- `parseEntry(serializeEntry({ wind: true, pollutant: "o3" }))` equals `{ wind: true, pollutant: "o3" }`.
- `serializeEntry({ wind: true })` is exactly `'{"v":1,"values":{"wind":true}}'`.
- `parseEntry` is `null` for `null`, `"not json"`, `'{"v":2,"values":{}}'`, `'{"v":1}'`, `'{"v":1,"values":[]}'`, `'{"v":1,"values":{"a":{"b":1}}}'`, `'{"v":1,"values":{"a":null}}'` and `'{"v":1,"values":{"a":3}}'`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run --project server tests/settings`
Expected: fails, the modules don't exist.

- [ ] **Step 3: Implement the three modules**

`hashId` is cyrb53, seed 0, as 14 hex digits:

```ts
export function hashId(id: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < id.length; i++) {
		const ch = id.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 2654435761);
		h2 = Math.imul(h2 ^ ch, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}
```

Signed in means `is_authenticated` truthy and `id` a non-empty string or a finite number. A doc
comment on `hashId` says it keeps the id from being readable, and isn't secret.

- [ ] **Step 4: Run them to see them pass**

Run: `npx vitest run --project server tests/settings`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/settings tests/settings
git commit -m "feat: storage, key and entry for saved settings"
```

### Task 2: The per-person store and the config option

**Files:**
- Create: `src/lib/settings/saved-settings.svelte.ts`
- Modify: `src/lib/config.svelte.ts` (the `savedSettings` field), `src/lib/user.svelte.ts` (`HostUser` gains `id?: unknown`; doc comment lists `id`), `src/lib/core.ts` and `src/lib/index.ts` (`export type { SettingsStorage } from "./settings/storage"`)
- Test: `tests/settings/saved-settings.test.ts`, `tests/config.test.ts`

**Interfaces:**
- Consumes: Task 1's `SettingsStorage`, `resolveStorage`, `readItem`, `writeItem`, `removeItem`, `settingsKey`, `ANON_KEY`, `SavedValues`, `parseEntry`, `serializeEntry`; `currentUser()`.
- Produces:
  - `MonitorMapConfig.savedSettings?: boolean | { storage?: SettingsStorage }`
  - ```ts
    interface SavedSettings {
    	/** The current person's key; reactive (follows currentUser()). */
    	readonly key: string;
    	/** The entry under `key`. With none and a user key: a copy of the anonymous entry, written under `key`. `{}` when nothing is saved or the entry is unreadable. */
    	read(): SavedValues;
    	/** Merges `changes` into the entry under `key` and writes it. */
    	save(changes: SavedValues): void;
    	/** Writes `values` as the whole entry under `key` (after pruning). */
    	replace(values: SavedValues): void;
    	/** Removes the entry under `key`. */
    	clear(): void;
    }
    ```
  - `createSavedSettings(storage: SettingsStorage, user: () => { is_authenticated?: unknown; id?: unknown } | undefined): SavedSettings`
  - `savedSettings(): SavedSettings | null`: from `monitorMapConfig().savedSettings` through `resolveStorage`, made once per `configureMonitorMap` call (a new call makes a new one); `null` when off or when `configureMonitorMap` wasn't called.

- [ ] **Step 1: Write the failing tests**

With an in-memory `SettingsStorage` (a `Map`):
- `save({ wind: true })` then `save({ pollutant: "o3" })`: storage holds `serializeEntry({ wind: true, pollutant: "o3" })` under `ANON_KEY`; `read()` returns both.
- `clear()` removes the key; `read()` is `{}`.
- `replace({ wind: false })` writes exactly that entry.
- First sign-in: anon entry `{ wind: true }`, user `{ is_authenticated: true, id: "7" }` with no entry: `read()` returns `{ wind: true }` and storage now holds it under the user key; the anon entry is unchanged.
- A user with an entry of their own reads theirs, not the anon one.
- A user whose stored entry is unreadable (`"not json"`) reads `{}` and the anon entry is not copied over it.
- `key` follows the user function (change what it returns, read `key` again).
- Storage whose methods throw: `read()` is `{}`, `save`, `replace` and `clear` return normally.
- `config.test.ts`: `configureMonitorMap({ maptilerKey: "a", nrelKey: "b", savedSettings: true })` then `monitorMapConfig().savedSettings` is `true`; `savedSettings()` is `null` without the field and a store with it (stub `globalThis.localStorage` with an in-memory object).

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run --project server tests/settings tests/config.test.ts`
Expected: the new tests fail.

- [ ] **Step 3: Implement the store, the config field, `HostUser.id` and the type exports**

- [ ] **Step 4: Run them to see them pass, plus the user spec**

Run: `npx vitest run --project server tests/settings tests/config.test.ts tests/user.test.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib tests
git commit -m "feat: the savedSettings option and the per-person store"
```

### Task 3: Dropping saved values that no longer fit

**Files:**
- Create: `src/lib/settings/prune.ts`
- Test: `tests/settings/prune.test.ts`

**Interfaces:**
- Consumes: `SavedValues`; map-sdk's `OptionsPreset`, `OptionRow` types (type imports only).
- Produces: `pruneSaved(saved: SavedValues, preset: OptionsPreset, resolveBasemap: (id: string) => string, basemapKey = "basemap"): SavedValues`

Rules: a key not in `preset.defaults` is dropped. A key whose row is built now (walk every group's
rows, a checkbox's and a `group` row's `children`) is checked: a `checkbox` value must be a boolean;
a `radio`/`select` value must be one of its choices' `value` or `matches`. A key with no row built
now keeps its value if its type matches the default's type. `basemapKey` skips the choice check and
becomes `resolveBasemap(value)` (a string is required).

- [ ] **Step 1: Write the failing tests**

- `{ gone: true, wind: true }` with defaults `{ wind: false }` and a wind checkbox → `{ wind: true }`.
- `{ wind: "yes" }` → `{}`.
- `{ pollutant: "co" }` with a pollutant radio offering `pm25`, `o3`, `none` → `{}`; `{ pollutant: "none" }` kept.
- `{ "weatherStations:reading": "pressure" }` against a radio offering `temperature`, `humidity` → `{}`.
- Review Focus 5: `{ collocationSites: true }` with `collocationSites` in defaults and no row built for it → kept.
- `{ collocationSites: "x" }` with no row built and a boolean default → dropped.
- `{ "ev:lvl3": false }` as a child of the `evStations` checkbox → kept.
- `{ basemap: "streets-v2-dark" }` with `resolveBasemap` returning `"streets-v4-dark"` → `{ basemap: "streets-v4-dark" }`.

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run --project server tests/settings/prune.test.ts`
Expected: fails, `pruneSaved` doesn't exist.

- [ ] **Step 3: Implement `pruneSaved`**

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run --project server tests/settings/prune.test.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/settings/prune.ts tests/settings/prune.test.ts
git commit -m "feat: drop saved settings the toolbar no longer offers"
```

### Task 4: The toolbar applies, saves, resets, prunes and switches

**Files:**
- Modify: `src/lib/options/monitor-map-toolbar.svelte.ts`, `src/lib/options/toolbar-groups.ts`
- Modify: `tests/browser/ToolbarHarness.svelte` (props `saved?: SavedSettings`, `metaLoaded?: boolean` default `true`, `initialized?: boolean` default `false`, `urlPollutant?: boolean`)
- Test: `tests/browser/saved-settings.test.ts`, `tests/options/toolbar-groups.test.ts`

**Interfaces:**
- Consumes: Task 2's `SavedSettings`, Task 3's `pruneSaved`, `applyOptionChange`, `initMapOptions`, `currentSelection`.
- Produces:
  - `createMonitorMapToolbar(map, manager, icons, weather, saved: SavedSettings | null = null)`; `manager` now `Pick<MonitorsManager, "pollutant" | "meta" | "setPollutant" | "initialized">`.
  - `buildToolbar` input gains `reset?: OptionRow`: when given, it is appended to the settings group's rows after a `{ kind: "separator", id: "separator-reset" }`.
  - Module state in `saved-settings.svelte.ts` or the toolbar module: `appliedKey: string | null` (the key whose entry is in `mapOptions` now), so a remount with the same key doesn't re-read.

Behavior, with `saved` given:
- A 6th argument `start: { urlPollutant: boolean } = { urlPollutant: false }`: `true` when the page's URL has a valid `?pollutant=`, which then wins over the saved one.
- **Setup, before `initMapOptions`'s `$effect.pre`:** if `saved.key !== appliedKey`, `applyOptionChange(entry, keys, targets)` with `entry = saved.read()` and `keys` its keys minus `pollutant` when `start.urlPollutant`. Then `appliedKey = saved.key`. (Before init, the pollutant only sets the store's wanted entry type; the layout also passes it to `init()`, Task 5.)
- **`onchange(next, changed)`:** `applyOptionChange` as today, then `saved.save(Object.fromEntries(changed.map((k) => [k, next[k]])))` (values only booleans and strings).
- **Reset:** `settingsGroup(map, { ..., reset: false })` and `reset` given to `buildToolbar` as `{ kind: "action", id: "reset", label: map.messages("mapsdk_options_reset"), icon: icons.reset, onclick }`. `onclick`: `saved.clear()`, then put `preset.defaults` back over `values` (the keys whose value differs) through `applyOptionChange`, without saving.
- **Prune:** an effect that runs once per `saved.key` when `manager.meta` is not null: `pruned = pruneSaved(saved.read(), preset, (id) => map.basemap.resolve(id))`; keys dropped go back to `preset.defaults[key]` through `applyOptionChange` (keys with no default are deleted from `mapOptions`); `saved.replace(pruned)` if anything was dropped or changed.
- **Person changes** (an effect on `saved.key`, skipping its first run): put the old entry's keys back to `preset.defaults` (as Reset does, without touching storage), then apply the new key's entry as in setup, then `appliedKey = saved.key`; the prune effect then runs for the new key.
- Without `saved`, nothing above happens and map-sdk's own Reset row is used, as today.

- [ ] **Step 1: Write the failing tests**

`toolbar-groups.test.ts`: with `reset` given, the settings group's last two rows are the separator
and that row; without it, the rows are the preset's.

`saved-settings.test.ts` (browser project; in-memory storage; `globalThis.USER` set per test,
`monitorMapUserChanged()` after each change; `vi.resetModules()` between tests so `mapOptions` and
`appliedKey` start fresh):
- **applies before defaults:** anon entry `{ wind: true, "type:purpleair": false, "weatherStations:reading": "humidity" }` → after mount `mapOptions.wind === true`, `mapOptions["type:purpleair"] === false`, `onreading` called with `"humidity"`, and the Overlays dropdown's Wind checkbox is checked.
- **Review Focus 1:** mount with `metaLoaded: false` and `{ "type:purpleair": false }`, then set `metaLoaded: true` → `mapOptions["type:purpleair"]` is still `false`, and the entry still holds it.
- **saves only changes:** click Wind → storage holds exactly `{"v":1,"values":{"wind":true}}`; pick O3 → the entry also holds `"pollutant":"o3"`.
- **Reset clears:** with an entry `{ wind: true }`, click Settings → `mapsdk_options_reset` → the key is gone from storage, `mapOptions.wind === false`, and nothing was written afterwards.
- **prunes after metadata:** entry `{ gone: true, wind: true }` → after mount with metadata, storage holds `{ wind: true }` and `"gone" in mapOptions` is false.
- **first sign-in copies:** anon `{ wind: true }`, `USER = { is_authenticated: true, id: "7" }` → the user key holds `{ wind: true }`.
- **switches person live:** mount as anon with `{ wind: true }`; then set `USER` to a user whose entry is `{ fireAndSmoke: false }` and call `monitorMapUserChanged()` → `mapOptions.wind === false` (back to default) and `mapOptions.fireAndSmoke === false`; nothing written under the anon key.
- **off without `saved`:** no storage calls, Reset is map-sdk's (`options-toolbar.test.ts`'s Reset spec still passes unchanged).

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run --project browser tests/browser/saved-settings.test.ts` and `npx vitest run --project server tests/options/toolbar-groups.test.ts`
Expected: the new tests fail.

- [ ] **Step 3: Implement the toolbar changes**

- [ ] **Step 4: Run the touched specs**

Run: `npx vitest run --project browser tests/browser/saved-settings.test.ts tests/browser/options-toolbar.test.ts tests/browser/toolbar-defaults.test.ts` and `npx vitest run --project server tests/options`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/options tests
git commit -m "feat: the toolbar keeps the settings the person changed"
```

### Task 5: Startup pollutant, the basemap on remount, and sjvair.com's widget

**Files:**
- Modify: `src/lib/options/pollutant-param.ts`, `src/lib/options/option-values.svelte.ts` (`bindBasemap`), `src/lib/MonitorMapLayout.svelte`, `src/App.svelte`
- Test: `tests/options/pollutant-param.test.ts`, `tests/options/map-options.test.ts`, `tests/browser/saved-settings.test.ts`

**Interfaces:**
- Consumes: Task 2's `savedSettings()`, Task 4's `createMonitorMapToolbar(..., saved, { urlPollutant })`.
- Produces:
  - `startupSelection(urlParam: unknown, saved: unknown): PollutantSelection | null`: `parsePollutantParam(urlParam) ?? parsePollutantParam(saved)`.
  - `bindBasemap(basemap: { defaultId: string; current: string; select(id: string): void; onFallback(...) }, keep = false)`: with `keep` and a string `mapOptions.basemap`, `basemap.select(mapOptions.basemap)`; then `mapOptions.basemap = keep ? basemap.current : basemap.defaultId`. Without `keep`, exactly as today.

`MonitorMapLayout`:
- `const saved = savedSettings();` before `createMonitorMapToolbar`, passed to it with `{ urlPollutant: parsePollutantParam(route.search.pollutant) !== null }`.
- The existing `?pollutant=none` check becomes `startupSelection(route.search.pollutant, saved?.read().pollutant) === "none"`.
- `loadMonitors` calls `monitorsManager.init(startupSelection(route.search.pollutant, saved?.read().pollutant))` (`"none"` still means the default, through `initPollutant`).
- `bindBasemap(map.basemap, saved !== null)` in `onMount`.
- `src/App.svelte`: `configureMonitorMap({ maptilerKey, nrelKey, savedSettings: true })`.

- [ ] **Step 1: Write the failing tests**

- `startupSelection("o3", "pm25")` is `"o3"`; `startupSelection(undefined, "none")` is `"none"`; `startupSelection("bogus", "o3")` is `"o3"`; `startupSelection(undefined, undefined)` is `null`.
- `bindBasemap` with `keep` and `mapOptions.basemap = "streets-dark"` calls `select("streets-dark")` and leaves `mapOptions.basemap` at `current`; without `keep`, the existing "resets the basemap on remount" spec still passes unchanged.
- Review Focus 2 (`saved-settings.test.ts`): the harness's manager reports `initialized: true` with pollutant `"pm25"`; anon entry `{ pollutant: "o3" }` → after mount `setPollutant` was called with `"o3"`. With `urlPollutant: true` it isn't.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run --project server tests/options` and `npx vitest run --project browser tests/browser/saved-settings.test.ts`
Expected: the new tests fail.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run them to see them pass**

Same commands; expected: all pass.

- [ ] **Step 5: Look at it in the browser**

With the local sjvair.com stack on :8000 (work hours, not minutes :40–:50), start `npm run dev`,
turn on Wind and pick O3, reload: Wind is on and O3 is picked; Reset, reload: defaults. Stop the dev
server right after.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "feat: sjvair.com's map keeps its settings across reloads"
```

### Task 6: Docs, deferrals and the version

**Files:**
- Modify: `README.md`, `CLAUDE.md`, `DEFERRED.md`, `docs/working-notes.md`, `package.json`, `package-lock.json`

- [ ] **Step 1: README for hosts**

A "Saved settings" section: the `savedSettings` option (`true`, or `{ storage }`); what's saved,
per person and device; the keys' prefix; Reset clears; `SettingsStorage` must answer synchronously
(an asynchronous store loads into memory first); storage that throws means no saving. "Who is
logged in" lists `id` as a third field read (hashed into the storage key, only when saving is on).

- [ ] **Step 2: CLAUDE.md**

Under "Options and toolbar", a bullet on `src/lib/settings/` and the order (saved values before
`initMapOptions`; prune after the metadata; Reset is monitor-map's row only with saving on). "Who is
logged in" lists `id`. "Entry, routing and keys" says `App.svelte` passes `savedSettings: true`.

- [ ] **Step 3: DEFERRED.md, under "Open", dated 2026-12-15, each with why and a revisit trigger**

Moving the stale-value check (or all of saving) into map-sdk (revisit when another host wants
device saving); settings in the URL for sharing a view (revisit when users ask to share a view;
the URL already wins over saved settings); syncing a signed-in user's settings through their
account (revisit when users ask for their settings on another device); following changes made in
another tab (revisit if someone reports two tabs disagreeing); saving the camera (the user,
2026-12-15: the map always opens on the Valley; revisit if the user asks).

- [ ] **Step 4: Version**

Run: `npm version 5.2.0 --no-git-tag-version`
Expected: `package.json` and `package-lock.json` show `5.2.0`.

- [ ] **Step 5: Working notes**

Add what cost time while building (for example, testing storage that throws on access).

- [ ] **Step 6: The full checks**

Run: `npm run format && npm run check && npm run lint && npm test && npm run test:bundle`
Expected: all pass. If `legend-stacking` fails in WebKit on the PR, say so and check whether the
change touched the toolbar's or the legend's layout (the Settings group gains one row).

- [ ] **Step 7: Commit**

```bash
git add README.md CLAUDE.md DEFERRED.md docs/working-notes.md package.json package-lock.json
git commit -m "chore: 5.2.0, saved settings docs and deferrals"
```
