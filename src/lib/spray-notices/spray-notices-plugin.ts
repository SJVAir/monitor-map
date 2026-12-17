import { sprayNoticesPlugin, type MapPlugin } from "@sjvair/map-sdk";
import type { SprayNoticesStore } from "@sjvair/map-sdk/stores";

/**
 * The map's spray notices layer: wraps map-sdk's spray notices preset (a badge per square-mile
 * section). `clustered` follows its Marker Clusters switch and is fixed when the plugin is built.
 */
export function mapSprayNoticesPlugin(store: SprayNoticesStore, clustered: boolean): MapPlugin {
	return sprayNoticesPlugin({
		id: "spray-notices",
		source: store.dataSource,
		meta: () => store.meta,
		layerLabel: "Pesticide sprays",
		cluster: clustered
	});
}
