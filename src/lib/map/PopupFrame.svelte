<script lang="ts">
	import type { Snippet } from "svelte";
	import X from "@lucide/svelte/icons/x";

	// The box every map popup's content sits in (`mapPopups`), with its Close button.

	interface Props {
		/** The Close button was pressed. */
		onclose: () => void;
		children: Snippet;
	}

	const { onclose, children }: Props = $props();
</script>

<div class="relative flex max-w-xs flex-col gap-2 p-1">
	<!-- First, so it takes the focus. 24×24 px (WCAG 2.5.8), inset from the edge; the title's side
	     padding keeps it clear. -->
	<button
		type="button"
		class="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-ring absolute top-1 right-1 flex size-6 items-center justify-center rounded-[var(--radius-control,var(--radius))] focus-visible:outline-2"
		aria-label="Close"
		onclick={onclose}
	>
		<X class="size-4" aria-hidden="true" />
	</button>
	{@render children()}
</div>

<style>
	/* maplibre's popup is white in every theme. `MAP_POPUP_CLASS` has this class. Not utilities:
	   maplibre's own CSS has no layer, so it would win over them. */
	:global(.monitor-map-popup .maplibregl-popup-content) {
		background: var(--popover);
		color: var(--popover-foreground);
	}
	:global(.monitor-map-popup.maplibregl-popup-anchor-top .maplibregl-popup-tip) {
		border-bottom-color: var(--popover);
	}
	:global(.monitor-map-popup.maplibregl-popup-anchor-bottom .maplibregl-popup-tip) {
		border-top-color: var(--popover);
	}
</style>
