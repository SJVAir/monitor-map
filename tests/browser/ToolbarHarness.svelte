<script lang="ts">
	import {
		OptionsToolbar,
		type MapContext,
		type OptionIcon,
		type OptionValues
	} from "@sjvair/map-sdk";
	import type { MonitorsMeta } from "@sjvair/sdk";
	import en from "@sjvair/map-sdk/messages/en.json";
	import { untrack } from "svelte";
	import Legend from "$lib/legend/Legend.svelte";
	import { createMonitorMapToolbar } from "$lib/options/monitor-map-toolbar.svelte.js";
	import type { ToolbarIcons } from "$lib/options/toolbar-groups";
	import type { SavedSettings } from "$lib/settings/saved-settings.svelte.js";

	interface Props {
		/** Called after each change is applied, with what the toolbar passed. */
		onchanged?: (next: OptionValues, changed: string[]) => void;
		/** Put a stand-in for monitor-map's collapsed search button (40×40) in the search slot. */
		withSearch?: boolean;
		/** map-sdk's English labels, for real widths; without it, labels are the message keys. */
		english?: boolean;
		/** Called with each reading passed to the weather store. */
		onreading?: (reading: string) => void;
		/** Called with each pollutant passed to the manager's `setPollutant`. */
		onsetpollutant?: (pollutant: "pm25" | "o3") => void;
		/** Saved settings to apply and save to; without it, saving is off. */
		saved?: SavedSettings;
		/** Whether the manager has its metadata (it can arrive after mount). */
		metaLoaded?: boolean;
		/** What the manager reports as `initialized`. */
		initialized?: boolean;
		/** Whether the page's URL has a valid `?pollutant=`. */
		urlPollutant?: boolean;
		/** The manager's pollutant at mount. */
		startPollutant?: "pm25" | "o3";
		/** Render monitor-map's legend card, wired as the layout wires it. */
		withLegend?: boolean;
		/** Whether a monitor panel is open, for the legend. */
		panelOpen?: boolean;
	}

	let {
		onchanged,
		withSearch = false,
		english = false,
		onreading,
		onsetpollutant,
		saved,
		metaLoaded = true,
		initialized = false,
		urlPollutant = false,
		startPollutant = "pm25",
		withLegend = false,
		panelOpen = false
	}: Props = $props();
	const messages: Record<string, string> = en;

	const icon: OptionIcon = { svg: "<svg></svg>" };
	const icons = Object.fromEntries(
		[
			"monitors",
			"pm25",
			"o3",
			"none",
			"collocation",
			"layers",
			"fireAndSmoke",
			"evStations",
			"overlays",
			"wind",
			"settings",
			"clusters",
			"basemap",
			"theme",
			"reset",
			"evLevel2",
			"evLevel3",
			"weatherStations",
			"sprayNotices",
			"methanePlumes",
			"weatherTemperature",
			"weatherHumidity",
			"weatherDewpoint",
			"weatherWind",
			"weatherPrecipitation"
		].map((k) => [k, icon])
	) as unknown as ToolbarIcons;

	const meta = {
		monitors: { purpleair: { label: "PurpleAir" }, airnow: { label: "AirNow" } },
		available_pollutants: ["pm25", "o3"],
		default_pollutant: "pm25"
	} as unknown as MonitorsMeta;

	const answer = <T,>(value: T) => Promise.resolve(value);
	const entries: Record<string, { label: string; units: string }> = {
		pm25: { label: "PM2.5", units: "µg/m³" },
		o3: { label: "Ozone", units: "ppb" }
	};
	const groupOf: Record<string, string> = { airnow: "reference", purpleair: "lowcost" };

	let current = $state("streets");
	const legendSection = () => ({
		pluginId: "monitors",
		title: "PM2.5",
		units: "µg/m³",
		scale: { kind: "range", levels: [{ min: 0, color: "#00e400", label: "Good", opacity: null }] }
	});
	const map = {
		plugins: [{ id: "monitors", legend: legendSection }],
		format: { number: (n: number) => String(n) },
		messages: (key: string) => (english ? (messages[key] ?? key) : key),
		metadata: {
			scale: () => answer("unavailable"),
			attribution: () => answer("unavailable"),
			entryType: ({ entryType }: { entryType: string }) =>
				answer(entries[entryType] ? { ...entries[entryType], precision: null } : "unavailable"),
			entryTypeHelp: ({ entryType }: { entryType: string }) => answer(`${entryType} help`),
			monitorTypeLabel: (type: string) =>
				answer(meta.monitors[type as keyof typeof meta.monitors]?.label ?? "unavailable"),
			monitorGroups: () =>
				answer([
					{ key: "reference", label: "Reference-grade", order: 1 },
					{ key: "lowcost", label: "Low-cost sensors", order: 2 }
				]),
			monitorTypeGroup: (type: string) => answer(groupOf[type] ?? "unavailable"),
			monitorTypeReports: () => answer(true)
		},
		basemap: {
			styles: [
				{ id: "streets", style: "", basemap: "Streets", name: "Default", isDefault: true },
				{ id: "streets-dark", style: "", basemap: "Streets", name: "Dark" }
			],
			defaultId: "streets",
			resolve(id: string) {
				return id === "streets" || id === "streets-dark" ? id : "streets";
			},
			get current() {
				return current;
			},
			select(id: string) {
				current = id;
			},
			onFallback: () => () => {}
		}
	} as unknown as MapContext;

	// Only the pollutant is state; the metadata stays a plain object, not a deep proxy.
	let pollutant = $state<string | null>(untrack(() => startPollutant));
	const manager = {
		get pollutant() {
			return pollutant;
		},
		get meta() {
			return metaLoaded ? meta : null;
		},
		get initialized() {
			return initialized;
		},
		setPollutant(p: "pm25" | "o3") {
			onsetpollutant?.(p);
			pollutant = p;
		}
	};

	const weather = {
		setReading(reading: string) {
			onreading?.(reading);
		}
	};

	// Read once, as the layout does.
	const toolbar = untrack(() =>
		createMonitorMapToolbar(map, manager, icons, weather, saved ?? null, { urlPollutant })
	);

	function onchange(next: OptionValues, changed: string[]) {
		toolbar.onchange(next, changed);
		onchanged?.(next, changed);
	}
</script>

<OptionsToolbar
	{map}
	groups={toolbar.preset.groups}
	values={toolbar.values}
	{onchange}
	defaults={toolbar.preset.defaults}
	basemapKey="basemap"
	search={withSearch ? searchStandIn : undefined}
/>

{#if withLegend}
	<Legend
		{map}
		{panelOpen}
		savedCollapsed={toolbar.legendCollapsed}
		onsave={toolbar.saveLegendCollapsed}
	/>
{/if}

{#snippet searchStandIn()}
	<button type="button" class="size-10" aria-label="Open search" data-search-stand-in></button>
{/snippet}
