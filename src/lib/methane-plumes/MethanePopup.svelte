<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { MethanePlumeCard } from "@sjvair/map-sdk";
	import PopupFrame from "$lib/map/PopupFrame.svelte";

	// A clicked methane source's popup: map-sdk's card with its links on.

	interface Props extends Omit<ComponentProps<typeof MethanePlumeCard>, "link"> {
		/** The Close button was pressed. */
		onclose: () => void;
	}

	const { source, meta, messages, format, onclose }: Props = $props();
</script>

<PopupFrame {onclose}>
	<div class="content">
		<MethanePlumeCard {source} {meta} {messages} {format} link />
	</div>
</PopupFrame>

<style>
	/* A long title wraps before the Close button. */
	.content :global(.mapsdk-methane-title) {
		padding-right: 1.75rem;
	}
</style>
