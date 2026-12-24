import { mount } from "svelte";
import type { MapContext } from "@sjvair/map-sdk";
import type { MethanePlumeProperties } from "@sjvair/map-sdk/data";
import type { MethanePlumesStore } from "@sjvair/map-sdk/stores";
import type { MapPopups } from "$lib/map/map-popup.svelte.js";
import MethanePopup from "./MethanePopup.svelte";

/** Opens a clicked methane plume's popup, from its `featureclick`. */
export function openMethanePopup(
	popups: MapPopups,
	map: MapContext,
	store: MethanePlumesStore,
	click: { properties: object; lngLat: [number, number]; touch: boolean }
): void {
	const source = click.properties as MethanePlumeProperties;
	popups.open({
		pluginId: "methane-plumes",
		refKey: source.refKey,
		lngLat: click.lngLat,
		touch: click.touch,
		mount: (target, onclose) =>
			mount(MethanePopup, {
				target,
				props: {
					source,
					// Live: the explorer's link comes with the metadata, which can arrive after the click.
					get meta() {
						return store.meta;
					},
					messages: map.messages,
					format: map.format,
					onclose
				}
			})
	});
}
