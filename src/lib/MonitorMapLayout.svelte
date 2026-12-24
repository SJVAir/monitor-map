<script lang="ts">
	import type { Snippet } from "svelte";
	import { mount, onDestroy, onMount, untrack } from "svelte";
	import { searchParams } from "sv-router";
	import BanIcon from "@lucide/svelte/icons/ban";
	import CloudRainIcon from "@lucide/svelte/icons/cloud-rain";
	import CloudSunIcon from "@lucide/svelte/icons/cloud-sun";
	import ContrastIcon from "@lucide/svelte/icons/contrast";
	import CrosshairIcon from "@lucide/svelte/icons/crosshair";
	import DropletIcon from "@lucide/svelte/icons/droplet";
	import DropletsIcon from "@lucide/svelte/icons/droplets";
	import EvChargerIcon from "@lucide/svelte/icons/ev-charger";
	import FactoryIcon from "@lucide/svelte/icons/factory";
	import FlameIcon from "@lucide/svelte/icons/flame";
	import LayersIcon from "@lucide/svelte/icons/layers";
	import MapIcon from "@lucide/svelte/icons/map";
	import Navigation2Icon from "@lucide/svelte/icons/navigation-2";
	import NetworkIcon from "@lucide/svelte/icons/network";
	import PaintGunIcon from "@lucide/svelte/icons/paint-gun";
	import RadioTowerIcon from "@lucide/svelte/icons/radio-tower";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import SettingsIcon from "@lucide/svelte/icons/settings";
	import SquareStackIcon from "@lucide/svelte/icons/square-stack";
	import ThermometerIcon from "@lucide/svelte/icons/thermometer";
	import WindIcon from "@lucide/svelte/icons/wind";
	import {
		collocationSitesPlugin,
		hmsFirePlugin,
		hmsSmokePlugin,
		OptionsToolbar
	} from "@sjvair/map-sdk";
	import { encodeRef, type MethanePlumeProperties } from "@sjvair/map-sdk/data";
	import { windPlugin } from "$lib/wind/wind-plugin.js";
	import { evPlugin } from "$lib/ev-stations/ev-plugin.svelte.js";
	import MethanePopup from "$lib/methane-plumes/MethanePopup.svelte";
	import { mapMethanePlumesPlugin } from "$lib/methane-plumes/methane-plumes-plugin.js";
	import { mapSprayNoticesPlugin } from "$lib/spray-notices/spray-notices-plugin.js";
	import { mapWeatherStationsPlugin } from "$lib/weather-stations/weather-stations-plugin.js";
	import { initWhenWanted, pollWhenWanted } from "$lib/map/init-when-wanted.svelte.js";
	import { mapMonitorsPlugin } from "$lib/monitors/monitors-plugin.js";
	import { createEvStore } from "$lib/ev-stations/ev-store.svelte.js";
	import EvPopup from "$lib/ev-stations/EvPopup.svelte";
	import { mapPopups } from "$lib/map/map-popup.svelte.js";
	import MapShell from "$lib/map/MapShell.svelte";
	import { createLiveMap } from "$lib/map/live-map.svelte.js";
	import { syncPlugins } from "$lib/map/sync-plugins.svelte.js";
	import LoadError from "$lib/LoadError.svelte";
	import { retryMonitorsLoad } from "$lib/monitors/retry-load.js";
	import { monitorsManager } from "$lib/monitors/monitors.svelte.js";
	import { filteredMonitors } from "$lib/monitors/filtered-source.svelte.js";
	import LegendOverlay from "$lib/legend/LegendOverlay.svelte";
	import {
		collocationSitesStore,
		hmsFireStore,
		hmsSmokeStore,
		methanePlumesStore,
		monitorsStore,
		weatherStationsStore,
		sprayNoticesStore
	} from "$lib/stores.svelte.js";
	import {
		bindBasemap,
		mapOptions,
		monitorsDisplay,
		selectSessionBasemap
	} from "$lib/options/option-values.svelte.js";
	import { createMonitorMapToolbar } from "$lib/options/monitor-map-toolbar.svelte.js";
	import type { ToolbarIcons } from "$lib/options/toolbar-groups";
	import { ROW_ICONS } from "$lib/options/row-icons";
	import pm25Icon from "$lib/assets/icons/pm25/pm25-02-particle-field.svg";
	import ozoneIcon from "$lib/assets/icons/ozone/ozone-08-sunrise-haze.svg";
	import { wantedPlugins } from "$lib/options/plugin-order";
	import {
		applyPollutantSelection,
		currentSelection,
		mountSelection,
		parsePollutantParam
	} from "$lib/options/pollutant-param";
	import { appliedSettings, savedSettings } from "$lib/settings/saved-settings.svelte.js";
	import Search from "$lib/search/Search.svelte";
	import { useMonitorMapRouter } from "./router-context";

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	const { route, navigate, basePath } = useMonitorMapRouter();

	// The map's state lives as long as this layout; MapView attaches the GL map when it mounts.
	const map = createLiveMap();

	// The toolbar's icons: the snippets below, and the EV level markers' SVG.
	const icons: ToolbarIcons = {
		monitors: monitorsIcon,
		pm25: pm25Image,
		o3: ozoneImage,
		none: noneIcon,
		collocation: collocationIcon,
		layers: layersIcon,
		fireAndSmoke: fireAndSmokeIcon,
		evStations: evStationsIcon,
		overlays: overlaysIcon,
		wind: windIcon,
		settings: settingsIcon,
		clusters: clustersIcon,
		basemap: basemapIcon,
		theme: themeIcon,
		reset: resetIcon,
		evLevel2: { svg: ROW_ICONS.evLevel2 },
		evLevel3: { svg: ROW_ICONS.evLevel3 },
		methanePlumes: methanePlumesIcon,
		sprayNotices: sprayNoticesIcon,
		weatherStations: weatherStationsIcon,
		weatherTemperature: weatherTemperatureIcon,
		weatherHumidity: weatherHumidityIcon,
		weatherDewpoint: weatherDewpointIcon,
		weatherWind: weatherWindIcon,
		weatherPrecipitation: weatherPrecipitationIcon
	};

	// The current person's saved settings, or null when the host left saving off.
	const saved = savedSettings();
	// Whose entry was applied before this mount: the toolbar applies the entry only if it isn't
	// this person's, and only then does the saved pollutant count (`mountSelection`).
	const appliedKey = appliedSettings.key;

	// The toolbar's groups, defaults and values, and where its changes go. A valid `?pollutant=`
	// wins over the saved one.
	const toolbarOptions = createMonitorMapToolbar(
		map,
		monitorsManager,
		icons,
		weatherStationsStore,
		saved,
		{ urlPollutant: parsePollutantParam(route.search.pollutant) !== null }
	);

	// With saving on, the map opens on the session's basemap. Selected here, before MapView's effect
	// creates the GL map with the style of `current`; in onMount it would load a second style.
	selectSessionBasemap(map.basemap, saved !== null);

	// The pollutant the map opens on: the URL's, else the saved one on the mount that applies it.
	const startPollutant = mountSelection(route.search.pollutant, saved, appliedKey);

	// Stations load the first time the row is turned on.
	initWhenWanted(
		weatherStationsStore,
		() => mapOptions.weatherStations === true,
		"Weather stations"
	);
	// ...and they poll only while it is on (this also resumes a remount's paused store).
	pollWhenWanted(weatherStationsStore, () => mapOptions.weatherStations === true);
	// Spray notices the same way.
	initWhenWanted(sprayNoticesStore, () => mapOptions.sprayNotices === true, "Pesticide sprays");
	pollWhenWanted(sprayNoticesStore, () => mapOptions.sprayNotices === true);

	// So do methane plumes.
	initWhenWanted(methanePlumesStore, () => mapOptions.methanePlumes === true, "Methane plumes");
	pollWhenWanted(methanePlumesStore, () => mapOptions.methanePlumes === true);

	// "?pollutant=none" (or a saved "none" without a URL pollutant) must turn monitors off before
	// the effects below first run, so the state->URL effect never sees monitors on and overwrites
	// the param.
	if (startPollutant === "none") {
		monitorsDisplay.monitorsOn = false;
	}

	// The load screen stays up until the monitors load, so a failure has to be shown on it.
	const loadFailed = $derived(monitorsStore.dataSource.status.state === "error");

	function loadMonitors(pollutant = mountSelection(route.search.pollutant, saved, appliedKey)) {
		// A rejected init() can be retried: a later call starts a fresh run.
		// "none" loads the default pollutant (init() ignores it).
		monitorsManager.init(pollutant).catch((error) => console.error(error));
	}

	loadMonitors(startPollutant);

	const panelOpen = $derived(route.pathname.startsWith(`${basePath}/monitor/`));
	const selectedId = $derived(panelOpen ? route.params.id : undefined);

	// The monitors the toolbar's Monitors rows let through; clusters are built from these.
	const monitorsSource = filteredMonitors(monitorsStore.dataSource, mapOptions);

	// The popup a clicked EV station or methane plume opens, one at a time.
	const popups = mapPopups(map);

	// EV chargers: each level is fetched the first time it is wanted. A failure shows in the legend
	// with a retry.
	const evStore = createEvStore();
	$effect(() => {
		const wanted = wantedPlugins(mapOptions, monitorsDisplay.monitorsOn, monitorsManager.pollutant);
		for (const [key, level] of [
			["ev-l2", "lvl2"],
			["ev-l3", "lvl3"]
		] as const) {
			if (wanted.has(key)) untrack(() => evStore.load(level)).catch(console.error);
		}
	});

	// The options decide which plugins are on the map, in DRAW_ORDER. Each clustered layer has its
	// own Marker Clusters switch (`clustered:<id>`), fixed when its plugin is built, and its own call,
	// so a switch rebuilds only that layer.
	const wanted = () =>
		wantedPlugins(mapOptions, monitorsDisplay.monitorsOn, monitorsManager.pollutant);
	const clustered = (id: "monitors" | "sprayNotices" | "ev") =>
		mapOptions[`clustered:${id}`] === true;
	syncPlugins(
		map,
		wanted,
		{
			monitors: () => ({
				plugin: mapMonitorsPlugin(monitorsSource, { clustered: clustered("monitors") }),
				// A removed plugin forgets its mode and selection, so each add passes them again.
				options: {
					selectionMode: "single",
					selection: selectedId ? { kind: "monitors", ids: [selectedId] } : null
				}
			})
		},
		() => clustered("monitors")
	);
	syncPlugins(
		map,
		wanted,
		{ "spray-notices": () => mapSprayNoticesPlugin(sprayNoticesStore, clustered("sprayNotices")) },
		() => clustered("sprayNotices")
	);
	syncPlugins(
		map,
		wanted,
		{
			"ev-l2": () =>
				evPlugin("lvl2", evStore.dataSource("lvl2"), {
					clustered: clustered("ev"),
					showsTooltip: (key) => !popups.shows("ev-l2", key)
				}),
			"ev-l3": () =>
				evPlugin("lvl3", evStore.dataSource("lvl3"), {
					clustered: clustered("ev"),
					showsTooltip: (key) => !popups.shows("ev-l3", key)
				})
		},
		() => clustered("ev")
	);

	// Wind, Fire & Smoke, methane plumes, collocation sites and weather stations take no build-time option, so they
	// sit in their own call without `deps`. DRAW_ORDER holds across the calls because `syncPlugins`
	// reads `map.plugins` (every plugin on the map, whichever call added it) to find the plugin to
	// add before.
	syncPlugins(map, wanted, {
		wind: () => windPlugin(),
		"hms-smoke": () =>
			hmsSmokePlugin({
				id: "hms-smoke",
				source: hmsSmokeStore.dataSource,
				layerLabel: "Smoke"
			}),
		"methane-plumes": () =>
			mapMethanePlumesPlugin(methanePlumesStore, {
				layerLabel: map.messages("mapsdk_methane_row"),
				showsTooltip: (key) => !popups.shows("methane-plumes", key)
			}),
		"hms-fire": () =>
			hmsFirePlugin({
				id: "hms-fire",
				source: hmsFireStore.groups,
				hotspots: hmsFireStore.hotspots,
				layerLabel: "Fires"
			}),
		"collocation-sites": () =>
			collocationSitesPlugin({
				id: "collocation-sites",
				source: collocationSitesStore.dataSource,
				layerLabel: "Collocation sites"
			}),
		"weather-stations": () => mapWeatherStationsPlugin(weatherStationsStore.dataSource)
	});

	// Keep the toolbar's pollutant (pm25 / o3 / none) and the "pollutant" URL param in
	// sync, both directions. init() only seeds the pollutant on the store's first-ever
	// initialization; this effect applies a later "?pollutant=" change (e.g. navigating in from
	// elsewhere, or back/forward) to an already-running map.
	$effect(() => {
		const selection = parsePollutantParam(route.search.pollutant);
		if (!monitorsManager.initialized || !selection) return;
		// Read current state via untrack: this effect must only react to the URL changing. Tracking
		// state here would make a UI-driven change re-trigger this effect before the effect below
		// syncs the URL, so it would see the stale URL and revert the user's change.
		untrack(() => {
			if (currentSelection(monitorsManager.pollutant, monitorsDisplay.monitorsOn) !== selection) {
				applyPollutantSelection(selection, { manager: monitorsManager, options: monitorsDisplay });
			}
		});
	});

	// ...and the reverse: reflect UI-driven changes back to the URL.
	$effect(() => {
		const selection = currentSelection(monitorsManager.pollutant, monitorsDisplay.monitorsOn);
		if (selection && searchParams.get("pollutant") !== selection) {
			searchParams.set("pollutant", selection);
		}
	});

	onMount(() => {
		// Without saving, each mount opens on the default basemap; with it, on the one selected at
		// setup. A basemap that fails to load reverts the value.
		const unbindBasemap = bindBasemap(map.basemap, saved !== null);
		// A failed load leaves its layer empty (map-sdk's legend shows the status); log it once.
		for (const store of [hmsSmokeStore, hmsFireStore, collocationSitesStore]) {
			store.init().catch(console.error);
		}
		// A previous instance of this layout paused polling in onDestroy; init() is a no-op by now.
		monitorsManager.resumeAutoUpdate();
		const offFeatureClick = map.on(
			"featureclick",
			({ pluginId, ref, properties, lngLat, touch }) => {
				// A station clicked on the map or picked from the list: its popup.
				if ((pluginId === "ev-l2" || pluginId === "ev-l3") && ref.kind === "feature") {
					const station = evStore.station(ref.id);
					if (!station) return;
					popups.open({
						pluginId,
						refKey: encodeRef(ref),
						lngLat,
						touch,
						mount: (target, onclose) => mount(EvPopup, { target, props: { station, onclose } })
					});
					return;
				}
				// A methane plume: its popup, which links to the source's area in the explorer.
				if (pluginId === "methane-plumes") {
					if (!properties) return;
					const source = properties as unknown as MethanePlumeProperties;
					popups.open({
						pluginId,
						refKey: source.refKey,
						lngLat,
						touch,
						mount: (target, onclose) =>
							mount(MethanePopup, {
								target,
								props: {
									source,
									// Live: the link comes with the metadata, which can arrive after the click.
									get meta() {
										return methanePlumesStore.meta;
									},
									messages: map.messages,
									format: map.format,
									onclose
								}
							})
					});
					return;
				}
				if (pluginId !== "monitors" || ref.kind !== "monitor") return;
				navigate(`${basePath}/monitor/:id`, { params: { id: ref.id } }).catch(console.error);
				map.easeTo({ center: lngLat, minZoom: 12 });
			}
		);
		return () => {
			offFeatureClick();
			unbindBasemap();
		};
	});

	// The selected monitor follows the route: the open panel's monitor, none once it closes.
	$effect(() => {
		const id = selectedId;
		map.setSelection("monitors", id ? { kind: "monitors", ids: [id] } : null);
	});

	onDestroy(() => {
		monitorsManager.pauseAutoUpdate();
		weatherStationsStore.pauseAutoUpdate();
		sprayNoticesStore.pauseAutoUpdate();
		methanePlumesStore.pauseAutoUpdate();
		map.destroy();
	});
</script>

<MapShell
	{map}
	ready={monitorsManager.initialized}
	{panelOpen}
	knownRoutes={[`${basePath}/monitor/`]}
	{basePath}
>
	{#snippet loadError()}
		{#if loadFailed}
			<LoadError
				message="Couldn't load air monitors."
				onretry={() => retryMonitorsLoad(monitorsStore, () => loadMonitors())}
			/>
		{/if}
	{/snippet}
	{#snippet toolbar()}
		<OptionsToolbar
			{map}
			groups={toolbarOptions.preset.groups}
			values={toolbarOptions.values}
			onchange={toolbarOptions.onchange}
			defaults={toolbarOptions.preset.defaults}
			basemapKey="basemap"
		>
			{#snippet search()}
				<Search {map} />
			{/snippet}
		</OptionsToolbar>
	{/snippet}
	{#snippet overlays()}
		<LegendOverlay
			{map}
			{panelOpen}
			savedCollapsed={toolbarOptions.legendCollapsed}
			onsave={toolbarOptions.saveLegendCollapsed}
		/>
	{/snippet}
	{@render children()}
</MapShell>

{#snippet monitorsIcon()}<RadioTowerIcon size={20} color="#4682b4" />{/snippet}
{#snippet pm25Image()}<img src={pm25Icon} alt="" width="20" height="20" />{/snippet}
{#snippet ozoneImage()}<img src={ozoneIcon} alt="" width="20" height="20" />{/snippet}
{#snippet noneIcon()}<BanIcon size={18} color="#778899" />{/snippet}
{#snippet collocationIcon()}<CrosshairIcon size={16} color="#4A5FC6" />{/snippet}
{#snippet layersIcon()}<LayersIcon size={20} color="#708090" />{/snippet}
{#snippet fireAndSmokeIcon()}<FlameIcon size={18} color="#ff4500" />{/snippet}
{#snippet evStationsIcon()}<EvChargerIcon size={18} color="#708090" />{/snippet}
{#snippet methanePlumesIcon()}<FactoryIcon size={18} color="#708090" />{/snippet}
{#snippet sprayNoticesIcon()}<PaintGunIcon size={18} color="#708090" />{/snippet}
{#snippet weatherStationsIcon()}<CloudSunIcon size={18} color="#708090" />{/snippet}
{#snippet weatherTemperatureIcon()}<ThermometerIcon size={18} color="#ff4500" />{/snippet}
{#snippet weatherHumidityIcon()}<DropletsIcon size={18} color="#1e90ff" />{/snippet}
{#snippet weatherDewpointIcon()}<DropletIcon size={18} color="#4682b4" />{/snippet}
{#snippet weatherWindIcon()}<Navigation2Icon size={18} color="#6a51a3" />{/snippet}
{#snippet weatherPrecipitationIcon()}<CloudRainIcon size={18} color="#4682b4" />{/snippet}
{#snippet overlaysIcon()}<SquareStackIcon size={20} color="#708090" />{/snippet}
{#snippet windIcon()}<WindIcon size={18} color="#1e90ff" />{/snippet}
{#snippet settingsIcon()}<SettingsIcon size={20} color="#696969" />{/snippet}
{#snippet clustersIcon()}<NetworkIcon size={18} color="#1e90ff" />{/snippet}
{#snippet basemapIcon()}<MapIcon size={18} color="#708090" />{/snippet}
{#snippet themeIcon()}<ContrastIcon size={18} color="#708090" />{/snippet}
{#snippet resetIcon()}<RotateCcwIcon size={16} />{/snippet}
