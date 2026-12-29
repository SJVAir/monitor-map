<script lang="ts">
	import type { Snippet } from "svelte";
	import { syncPollutantUrl } from "$lib/options/pollutant-url.svelte.js";
	import { router } from "./pollutant-url-router";
	import { fakeMap } from "./pollutant-url-map.svelte.js";

	let { children }: { children: Snippet } = $props();

	syncPollutantUrl(router.current!.route, { manager: fakeMap, options: fakeMap }, (selection) =>
		fakeMap.steps.push(selection)
	);
</script>

<p>Map</p>
{@render children()}
