import {
	hmsOptions,
	methanePlumesOptions,
	monitorsOptions,
	settingsGroup,
	sprayNoticesOptions,
	weatherStationsOptions,
	type MapContext,
	type OptionsPreset,
	type OptionValues
} from "@sjvair/map-sdk";
import type { WeatherStationsStore } from "@sjvair/map-sdk/stores";
import { untrack } from "svelte";
import type { MonitorsManager } from "$lib/monitors/monitors.svelte.js";
import { carrySaved } from "$lib/settings/carry";
import { LEGEND_COLLAPSED_KEY, pruneSaved } from "$lib/settings/prune";
import { appliedSettings, type SavedSettings } from "$lib/settings/saved-settings.svelte.js";
import {
	applyOptionChange,
	initMapOptions,
	mapOptions,
	monitorsDisplay,
	toolbarValues
} from "./option-values.svelte.js";
import { currentSelection, parsePollutantParam } from "./pollutant-param";
import { buildToolbar, clusterTypes, type ToolbarIcons } from "./toolbar-groups";

export interface MonitorMapToolbar {
	/** The toolbar's groups and defaults, rebuilt as the metadata, pollutant and basemap change. */
	readonly preset: OptionsPreset;
	/** The values to show: `mapOptions` plus the manager's pollutant. */
	readonly values: OptionValues;
	/** For `OptionsToolbar`'s `onchange`. */
	onchange(next: OptionValues, changed: string[]): void;
	/** The legend card's saved (or this session's) state: folded or not. Always false without saving. */
	readonly legendCollapsed: boolean;
	/** For the legend's chevron: saves the person's choice. Undefined when saving is off. */
	readonly saveLegendCollapsed: ((collapsed: boolean) => void) | undefined;
}

/**
 * The options toolbar's wiring for a map: its preset, the values it shows, and where a change
 * goes. Call during component setup; it registers effects.
 *
 * With `saved`, the current person's saved entry applies before the defaults fill in, each change
 * the person makes in the toolbar is saved, Reset clears the entry, saved values the toolbar no
 * longer offers are dropped once the metadata is in, and a change of person switches to that
 * person's entry. The legend card's state rides along in the same entry, under
 * `LEGEND_COLLAPSED_KEY` in `mapOptions`: Reset and a change of person remove or replace it like a
 * toolbar value. `start.urlPollutant`: the page's URL has a valid `?pollutant=`, which wins over
 * the saved one.
 */
export function createMonitorMapToolbar(
	map: MapContext,
	manager: Pick<MonitorsManager, "pollutant" | "meta" | "setPollutant" | "initialized">,
	icons: ToolbarIcons,
	weather: Pick<WeatherStationsStore, "setReading">,
	saved: SavedSettings | null = null,
	start: { urlPollutant: boolean } = { urlPollutant: false }
): MonitorMapToolbar {
	// Once per map: it keeps what the metadata answers. The groups follow the metadata, the
	// pollutant and the basemap the map draws, so they're rebuilt in a $derived.
	const monitors = monitorsOptions(map);
	const weatherIcons = {
		row: icons.weatherStations,
		temperature: icons.weatherTemperature,
		humidity: icons.weatherHumidity,
		dewpoint: icons.weatherDewpoint,
		wind: icons.weatherWind,
		precipitation: icons.weatherPrecipitation
	};
	const preset = $derived(
		buildToolbar({
			monitors,
			settings: settingsGroup(map, {
				icon: icons.settings,
				// A switch per layer, on `clustered:<id>`; EV Chargers is one for both levels.
				clusters: { icon: icons.clusters, types: clusterTypes(icons) },
				basemap: { icons: { basemap: icons.basemap, theme: icons.theme } },
				// With saving on, Reset is monitor-map's own row (below), so it can clear the entry.
				reset: saved ? false : { icon: icons.reset }
			}),
			hms: hmsOptions(map, { icon: icons.fireAndSmoke }),
			// In the $derived, as hmsOptions: the reading labels are read when it's called, from
			// metadata that arrives later (map-sdk caches the answers per map).
			weather: weatherStationsOptions(map, { icons: weatherIcons }),
			// In the $derived too: the labels come from map.messages when the presets are called.
			methane: methanePlumesOptions(map, { icons: { row: icons.methanePlumes } }),
			sprayNotices: sprayNoticesOptions(map, { icons: { row: icons.sprayNotices } }),
			meta: manager.meta,
			selection: currentSelection(manager.pollutant, monitorsDisplay.monitorsOn),
			layersLabel: map.messages("mapsdk_options_layers"),
			overlaysLabel: map.messages("mapsdk_options_overlays"),
			icons,
			reset: saved
				? {
						kind: "action",
						id: "reset",
						label: map.messages("mapsdk_options_reset"),
						icon: icons.reset,
						onclick: reset
					}
				: undefined
		})
	);

	// The pollutant shows the manager's; before it has one, the default's key.
	const values = $derived(
		toolbarValues(
			manager.pollutant,
			monitorsDisplay.monitorsOn,
			String(preset.defaults.pollutant ?? "pm25")
		)
	);

	const targets = { manager, basemap: map.basemap, weather };
	// Saved keys the setup left alone (the pollutant, when the URL has one): pruning one of them
	// doesn't put its default back over what the URL asked for.
	let notApplied: string[] = [];

	/** Puts `keys` back to their defaults; a key with no default yet leaves `mapOptions`. Never saves. */
	function backToDefaults(keys: Iterable<string>) {
		const { defaults } = preset;
		const changed: string[] = [];
		for (const key of keys) {
			if (key in defaults) {
				if (values[key] !== defaults[key]) changed.push(key);
			} else if (key !== "pollutant") {
				delete mapOptions[key];
			}
		}
		applyOptionChange({ ...values, ...defaults }, changed, targets);
	}

	/** Shows the current person's entry, after putting the previous one's keys back. Saves only to store
	 * an entry from 5.3 or earlier in today's form. */
	function applySaved(store: SavedSettings, skipPollutant: boolean) {
		// Reads before anything can save under the new key: a first sign-in copies here. An entry from
		// 5.3 or earlier is carried over here, so its values show before the metadata arrives.
		const raw = store.read();
		const entry = carrySaved(raw, preset);
		// Stored in the new form at once: a change saved before the prune merges into it, and the
		// prune's carry would otherwise read that change against the old keys and undo it.
		if ("clustered" in raw || "evStations" in raw) store.replace(entry);
		const keys = Object.keys(entry);
		notApplied = skipPollutant && "pollutant" in entry ? ["pollutant"] : [];
		// A pollutant the entry sets isn't put back to the default first: that would fetch twice.
		const setsPollutant =
			!notApplied.includes("pollutant") && parsePollutantParam(entry.pollutant) !== null;
		if (appliedSettings.key !== null) {
			backToDefaults(appliedSettings.keys.filter((key) => !(setsPollutant && key === "pollutant")));
		}
		applyOptionChange(
			entry,
			keys.filter((key) => !notApplied.includes(key)),
			targets
		);
		appliedSettings.key = store.key;
		appliedSettings.keys = keys;
	}

	function reset() {
		if (!saved) return;
		// The entry's keys too: a type key saved before the metadata has no default yet, and would
		// otherwise stay over the default that arrives with it.
		const defaults = Object.keys(preset.defaults);
		const keys = [...defaults, ...appliedSettings.keys.filter((key) => !defaults.includes(key))];
		saved.clear();
		appliedSettings.keys = [];
		backToDefaults(keys);
	}

	if (saved) {
		// Before initMapOptions's first run, so the defaults fill only what wasn't saved. A remount
		// with the same person keeps what's in mapOptions.
		if (saved.key !== appliedSettings.key) applySaved(saved, start.urlPollutant);

		// A change of person while showing: that person's entry, straight away.
		$effect.pre(() => {
			if (saved.key !== appliedSettings.key) untrack(() => applySaved(saved, false));
		});

		// Once per person, after the metadata: drop saved values the toolbar no longer offers.
		let prunedFor: string | null = null;
		$effect(() => {
			if (!manager.meta) return;
			const key = saved.key;
			if (key === prunedFor) return;
			prunedFor = key;
			untrack(() => {
				const entry = saved.read();
				// Pruned after the carry, but compared with what's stored: the old keys count as dropped,
				// so the carried entry is saved.
				const pruned = pruneSaved(carrySaved(entry, preset), preset, (id) =>
					map.basemap.resolve(id)
				);
				const dropped = Object.keys(entry).filter((k) => !(k in pruned));
				const changed = Object.keys(pruned).filter((k) => pruned[k] !== entry[k]);
				if (dropped.length === 0 && changed.length === 0) return;
				backToDefaults(dropped.filter((k) => !notApplied.includes(k)));
				applyOptionChange(
					pruned,
					changed.filter((k) => !notApplied.includes(k)),
					targets
				);
				saved.replace(pruned);
				appliedSettings.keys = Object.keys(pruned);
			});
		});
	}

	// Defaults that arrive later (a type key once the metadata loads) fill in; a value the user
	// already has, including one from before a remount or a saved one, stays.
	$effect.pre(() => initMapOptions(preset.defaults));

	function onchange(next: OptionValues, changed: string[]) {
		// A person change not yet followed: read their entry before saving into it.
		if (saved && saved.key !== appliedSettings.key) applySaved(saved, false);
		applyOptionChange(next, changed, targets);
		if (!saved) return;
		// Only the person's own changes save: values are booleans and strings.
		saved.save(Object.fromEntries(changed.map((key) => [key, next[key]])));
		appliedSettings.keys = [
			...appliedSettings.keys,
			...changed.filter((key) => !appliedSettings.keys.includes(key))
		];
	}

	// With saving off the legend keeps its own state, as before saving existed.
	const saveLegendCollapsed = saved
		? (collapsed: boolean) =>
				onchange({ ...values, [LEGEND_COLLAPSED_KEY]: collapsed }, [LEGEND_COLLAPSED_KEY])
		: undefined;

	return {
		get preset() {
			return preset;
		},
		get values() {
			return values;
		},
		onchange,
		get legendCollapsed() {
			return mapOptions[LEGEND_COLLAPSED_KEY] === true;
		},
		saveLegendCollapsed
	};
}
