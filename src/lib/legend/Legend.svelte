<script lang="ts">
	import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
	import InfoIcon from "@lucide/svelte/icons/info";
	import { untrack } from "svelte";
	import { Legend, legendSection, type MapContext } from "@sjvair/map-sdk";
	import { isWideLayout } from "$lib/map/layout";

	interface Props {
		map: MapContext;
		panelOpen?: boolean;
		/** The person's saved choice (folded or not); a change (Reset, another person) applies. */
		savedCollapsed?: boolean;
		/** Called with each click on the chevron, never for the narrow screen's automatic fold. */
		onsave?: (collapsed: boolean) => void;
	}

	let { map, panelOpen = false, savedCollapsed = false, onsave }: Props = $props();

	// Independent of which sections are active, so toggling a layer doesn't reset it.
	// The saved choice is where it starts.
	let lastSaved = untrack(() => savedCollapsed);
	let collapsed = $state(lastSaved);
	// True while the legend is collapsed because a panel opened, until the user touches it.
	let autoCollapsed = false;
	let wasPanelOpen = false;

	// On a narrow screen the panel takes the bottom half of the map, so opening one collapses
	// the legend; closing it reopens the legend only if the user hasn't touched it since.
	$effect(() => {
		const open = panelOpen;
		untrack(() => {
			if (open && !wasPanelOpen && !collapsed && !isWideLayout()) {
				collapsed = true;
				autoCollapsed = true;
			} else if (!open && wasPanelOpen) {
				if (autoCollapsed) collapsed = false;
				autoCollapsed = false;
			}
			wasPanelOpen = open;
		});
	});

	// A saved choice that changes while showing (Reset, another person's entry) wins over
	// whatever the legend shows. Only a change of the prop counts: the automatic fold at mount, and
	// a click with saving off (the prop never changes), stay.
	$effect(() => {
		const next = savedCollapsed;
		untrack(() => {
			if (next === lastSaved) return;
			lastSaved = next;
			collapsed = next;
			autoCollapsed = false;
		});
	});

	function toggle() {
		collapsed = !collapsed;
		autoCollapsed = false;
		onsave?.(collapsed);
	}

	// What map-sdk's Legend would list: a scale with levels, or a status line for a plugin that is
	// loading or failing. The card is hidden while there is none.
	const hasSections = $derived(
		map.plugins.some((plugin) => {
			const data = plugin.legend?.();
			if (!data) return false;
			if ("status" in data) return data.status.state !== "ready";
			return legendSection(data, map.format) !== null;
		})
	);
</script>

{#if hasSections}
	<!-- Capped by its container (below the options toolbar) and a fixed maximum; the scales
	     scroll while the header stays in view. -->
	<div
		class="pointer-events-auto flex max-h-[min(100%,28rem)] w-84 max-w-[calc(var(--mapsdk-map-width,100vw)-1rem-3rem-8px)] flex-col rounded-md bg-white shadow"
	>
		<button
			type="button"
			class="flex w-full shrink-0 cursor-pointer items-center gap-2 px-4 py-2 font-semibold"
			aria-expanded={!collapsed}
			onclick={toggle}
		>
			<InfoIcon size={18} class="text-gray-500" />
			<span class="flex-1 text-left">Legend</span>
			<ChevronDownIcon size={18} class="transition-transform {collapsed ? '-rotate-90' : ''}" />
		</button>
		<!-- Kept mounted (hidden) when collapsed so the legend doesn't re-read the theme on expand. -->
		<div
			class="min-h-0 overflow-y-auto border-t border-gray-200 px-4 py-3 {collapsed ? 'hidden' : ''}"
		>
			<Legend {map} order="top-first" framed={false} />
		</div>
	</div>
{/if}
