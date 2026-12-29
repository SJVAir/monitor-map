<script lang="ts">
	import { createMap, type MapContext } from "@sjvair/map-sdk";
	import MapShell from "$lib/map/MapShell.svelte";
	import ToolbarHarness from "./ToolbarHarness.svelte";

	interface Props {
		/** The basemap's style; the spec answers or fails the request for it. */
		styleUrl: string;
		onmap: (map: MapContext) => void;
	}

	let { styleUrl, onmap }: Props = $props();

	// svelte-ignore state_referenced_locally
	const map = createMap({
		config: {
			maptilerKey: "unused",
			basemaps: {
				defaultId: "local",
				styles: [{ id: "local", style: styleUrl, basemap: "Local", name: "Default" }]
			}
		}
	});
	// svelte-ignore state_referenced_locally
	onmap(map);
</script>

<div class="h-screen w-full">
	<MapShell {map} ready={true} panelOpen={false} routerEscapeHatch={false}>
		{#snippet loadError()}
			{#if map.basemap.failed}<p>On the load screen</p>{/if}
		{/snippet}
		{#snippet toolbar()}
			<ToolbarHarness english />
		{/snippet}
	</MapShell>
</div>
