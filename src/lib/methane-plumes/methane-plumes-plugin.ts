import { methanePlumesPlugin, type MapPlugin } from "@sjvair/map-sdk";
import type { MethanePlumesStore } from "@sjvair/map-sdk/stores";

/**
 * The map's methane plumes layer: wraps map-sdk's methane plumes preset (each source's newest plume,
 * as its image). A click or a tap opens the layout's popup (`MethanePopup`), so a tap leaves no hover
 * card, and `showsTooltip` answers false for the source the popup shows.
 */
export function mapMethanePlumesPlugin(
	store: MethanePlumesStore,
	options: { layerLabel: string; showsTooltip: (refKey: string) => boolean }
): MapPlugin {
	return methanePlumesPlugin({
		id: "methane-plumes",
		source: store.dataSource,
		meta: () => store.meta,
		layerLabel: options.layerLabel,
		tooltipOnTouch: false,
		showsTooltip: options.showsTooltip
	});
}
