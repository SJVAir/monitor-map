<script lang="ts">
	import MapPinIcon from "@lucide/svelte/icons/map-pin";
	import SearchIcon from "@lucide/svelte/icons/search";
	import type { MapContext } from "@sjvair/map-sdk";
	import { useMonitorMapRouter } from "../router-context";
	import { debounce } from "$lib/utils";
	import { searchPin } from "./search-pin.svelte.js";
	import { monitorSearch, geocode, type SearchResult } from "./service";

	interface SearchProps {
		map: MapContext;
	}

	const { map }: SearchProps = $props();
	const { navigate, basePath } = useMonitorMapRouter();

	let collapsed = $state(true);
	let searchText = $state("");
	let results: SearchResult[] = $state([]);
	// The layout passes one MapContext for the widget's lifetime.
	// svelte-ignore state_referenced_locally
	const pin = searchPin(map);
	let inputEl: HTMLInputElement | null = $state(null);

	function clickOutside(node: HTMLElement) {
		function handler(e: MouseEvent) {
			if (!collapsed && !node.contains(e.target as Node)) {
				collapsed = true;
				searchText = "";
				results = [];
			}
		}
		document.addEventListener("click", handler, true);
		return {
			destroy() {
				document.removeEventListener("click", handler, true);
			}
		};
	}

	async function openSearch() {
		if (collapsed) {
			collapsed = false;
			inputEl?.focus();
		}
	}

	function clearSearch() {
		searchText = "";
		results = [];
		pin.clear();
	}

	async function handleInput() {
		const query = searchText;
		if (!query) {
			results = [];
			pin.clear();
			return;
		}
		const monitorResults = await monitorSearch(query);
		if (searchText !== query) return;
		if (monitorResults.length) {
			results = monitorResults;
		} else if (query.length > 4) {
			const geo = await geocode(query);
			if (searchText !== query) return;
			results = geo;
		} else {
			results = [];
		}
	}

	const debouncedSearch = debounce(handleInput, 500);

	async function selectMonitor(result: Extract<SearchResult, { type: "monitor" }>) {
		collapsed = true;
		searchText = "";
		results = [];
		pin.clear();
		if (result.monitor.position) {
			const { coordinates } = result.monitor.position;
			map.flyTo({ center: [coordinates[0], coordinates[1]], zoom: 12 });
		}
		await navigate(`${basePath}/monitor/:id`, { params: { id: result.monitor.id } });
	}

	function selectGeocode(result: Extract<SearchResult, { type: "geocode" }>) {
		const { feature } = result;
		pin.clear();
		const center: [number, number] = [feature.center[0], feature.center[1]];
		pin.place(center);
		const isAddress = feature.place_type?.[0] === "address";
		map.flyTo({ center, ...(isAddress && { zoom: 16 }) });
		results = [];
		collapsed = true;
	}
</script>

<div
	class={[
		"flex flex-col overflow-hidden bg-white shadow transition-all duration-300 select-none",
		collapsed ? "h-10 w-10 rounded-md" : "w-[22.5rem] max-w-full rounded-lg",
		!collapsed && results.length ? "max-h-90" : "max-h-10"
	]}
	use:clickOutside
>
	<div class="flex h-10 w-full shrink-0 items-center">
		<button
			class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-gray-700"
			onclick={openSearch}
			aria-label="Open search"
		>
			<SearchIcon size="20" />
		</button>
		<div class="flex h-full w-full items-center overflow-hidden">
			<input
				bind:this={inputEl}
				bind:value={searchText}
				oninput={debouncedSearch}
				type="text"
				placeholder="Search monitors or locations..."
				class="h-full w-full border-none bg-transparent px-2 text-sm outline-none"
				tabindex={collapsed ? -1 : 0}
			/>
			{#if searchText && !collapsed}
				<button
					onclick={clearSearch}
					class="cursor-pointer px-2 text-xl leading-none text-gray-400 hover:text-gray-600"
					aria-label="Clear search">×</button
				>
			{/if}
		</div>
	</div>
	<div
		class={[
			"divide-y divide-gray-100 overflow-y-auto transition-all duration-300",
			!collapsed ? "max-h-80" : "max-h-0"
		]}
	>
		{#each results as result (result.type === "monitor" ? result.monitor.id : result.feature.place_name)}
			{#if result.type === "monitor"}
				<button
					onclick={() => selectMonitor(result)}
					class="flex h-12 w-full items-center bg-white px-4 text-left hover:brightness-95"
				>
					{#if result.logo.url}
						<img
							src={result.logo.url}
							alt={result.logo.alt}
							class="mr-3 h-10 w-10 shrink-0 object-contain"
						/>
					{/if}
					<span class="truncate text-sm">{result.monitor.name}</span>
				</button>
			{:else}
				{@const comma = result.feature.place_name.indexOf(",")}
				<button
					onclick={() => selectGeocode(result)}
					class="flex h-12 w-full items-center gap-3 bg-white px-4 text-left hover:brightness-95"
				>
					<MapPinIcon class="text-brand h-6 w-6 shrink-0" />
					<div class="min-w-0">
						<p class="truncate text-sm font-medium">
							{result.feature.place_name.substring(0, comma < 0 ? undefined : comma)}
						</p>
						{#if comma >= 0}
							<p class="text-muted-foreground truncate text-xs">
								{result.feature.place_name.substring(comma + 1).trim()}
							</p>
						{/if}
					</div>
				</button>
			{/if}
		{/each}
	</div>
</div>
