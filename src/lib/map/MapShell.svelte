<script lang="ts" module>
	import type { Snippet } from "svelte";
	import type { MapContext } from "@sjvair/map-sdk";

	export interface MapShellProps {
		/** The map to show, from `createMap()` (the monitor map uses `createLiveMap()`). */
		map: MapContext;
		/**
		 * True once the caller's own data managers have finished their initial
		 * load. The shell hides the load screen once the map is ready AND this
		 * is true.
		 */
		ready: boolean;
		/**
		 * Rendered on the load screen, under the logo, for as long as the load screen is up.
		 * Render it only when something the load screen waits for failed (e.g. a message and a
		 * retry): the caller's own data, or the map's first basemap (`map.basemap.failed`). Once the
		 * load screen is gone, the shell itself shows a failed basemap, over the map.
		 */
		loadError?: Snippet;
		/** True when the routed detail panel (`children`) should be visible */
		panelOpen: boolean;
		/**
		 * Path prefixes that are part of this map's own routed panel (e.g.
		 * [`${basePath}/monitor/`]) — internal navigation to these should not
		 * trigger the escape-hatch full-page navigation below.
		 */
		knownRoutes?: Array<string>;
		/** The options toolbar (map-sdk's `OptionsToolbar`), passed to `MapView`'s `toolbar`. */
		toolbar?: Snippet;
		/**
		 * Absolutely-positioned content over the map (the legend), rendered in `MapView`'s
		 * `overlays`, so it can read `--mapsdk-toolbar-height` and goes inert with the map.
		 */
		overlays?: Snippet;
		/** The routed detail panel content */
		children?: Snippet;
		/**
		 * Base path to use for the sv-router escape-hatch's "known" root route.
		 * If provided, used directly instead of reading `basePath` from
		 * `useMonitorMapRouter()`. Only relevant when `routerEscapeHatch` is
		 * enabled.
		 */
		basePath?: string;
		/**
		 * Whether to install the sv-router escape-hatch (`pageshow`/`click`
		 * listeners that force a full-page navigation for links outside this
		 * map's own routes). Defaults to `true`, preserving the existing
		 * full-page-map behavior. When `true` and no `basePath` prop is given,
		 * `MapShell` falls back to reading `basePath` from
		 * `useMonitorMapRouter()`. Set to `false` to embed `MapShell` inside a
		 * host app with its own routing — this also skips calling
		 * `useMonitorMapRouter()` entirely, so no `provideMonitorMapRouter(...)`
		 * ancestor is required.
		 */
		routerEscapeHatch?: boolean;
	}
</script>

<script lang="ts">
	import LoadScreen, {
		disable as disableLoadScreen,
		loadScreenState
	} from "$lib/LoadScreen.svelte";
	import LoadError from "$lib/LoadError.svelte";
	import { untrack } from "svelte";
	import { MapView } from "@sjvair/map-sdk";
	import { escapesMap } from "$lib/map/escape-hatch";
	import { useMonitorMapRouter } from "$lib/router-context";

	let {
		map,
		ready,
		loadError,
		panelOpen,
		knownRoutes = [],
		toolbar,
		overlays,
		children,
		basePath: providedBasePath,
		routerEscapeHatch = true
	}: MapShellProps = $props();

	// The toolbar's wide/narrow switch measures this box, not the map's, so opening the panel
	// (which narrows the map) doesn't collapse it. `$state` so `MapView` sees it once bound.
	let shell = $state<HTMLElement>();

	// Read once, at setup: the escape hatch's listeners and their root path are installed below
	// for the shell's lifetime, so later prop changes are deliberately ignored.
	const escapeHatch = untrack(() => routerEscapeHatch);
	const basePath =
		untrack(() => providedBasePath) ?? (escapeHatch ? useMonitorMapRouter().basePath : "");

	$effect(() => {
		// `map.ready` is map-sdk's signal that the style loaded and the map went idle.
		if (map.ready && ready) {
			disableLoadScreen();
		}
	});

	/**
	 * HACK: Fix for escaping sv-router and allowing navigation to other pages,
	 * as well as navigating back
	 */
	if (escapeHatch) {
		const rootPath = basePath || "/";

		window.addEventListener("pageshow", (e) => {
			if (e.persisted) window.location.reload();
		});

		document.addEventListener(
			"click",
			(e) => {
				const anchor = e.composedPath().find((el) => el instanceof HTMLAnchorElement);
				if (anchor && escapesMap(anchor, e, { rootPath, knownRoutes })) {
					e.stopImmediatePropagation();
					window.location.href = anchor.href;
				}
			},
			{ capture: true }
		);
	}
</script>

<div bind:this={shell} class="relative flex h-full w-full flex-col md:flex-row">
	<LoadScreen error={loadError} />
	<div class="relative flex-1 overflow-hidden">
		<MapView
			{map}
			layoutRoot={shell}
			label="Air quality monitor map"
			controls="engine"
			featureList={{ reveal: "focus" }}
			selectionBar={false}
			tooltip="pointer"
			class="h-full w-full"
			{toolbar}
			overlays={mapOverlays}
		/>
	</div>
	<div
		class={[
			"panel-containr w-full shrink-0 overflow-hidden",
			panelOpen ? "h-1/2 md:h-full md:w-1/3" : "md:w-0"
		]}
	>
		<div
			class={[
				"panel-contet h-full duration-300 ease-in-out",
				panelOpen
					? "translate-y-0 md:translate-x-0"
					: "translate-y-full md:translate-x-full md:translate-y-0"
			]}
		>
			{@render children?.()}
		</div>
	</div>
</div>

{#snippet mapOverlays()}
	{@render overlays?.()}
	<!-- The load screen shows only the first time a page opens the map. Later, a map left without a
	     basemap would be blank. No z-index, so the toolbar and its menus stay above this. -->
	{#if map.basemap.failed && !loadScreenState.enabled}
		<div
			class="pointer-events-none absolute inset-x-0 top-[var(--mapsdk-toolbar-height,0px)] bottom-0 flex items-center justify-center p-4"
		>
			<div class="pointer-events-auto rounded-md bg-white p-4 shadow">
				<LoadError
					message="Couldn't load the map."
					onretry={() => map.basemap.select(map.basemap.current)}
				/>
			</div>
		</div>
	{/if}
{/snippet}
