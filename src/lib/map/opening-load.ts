import type { MapContext } from "@sjvair/map-sdk";
import type { monitorsStore } from "$lib/stores.svelte.js";

/** What the map needs before it can be shown: the monitors and a basemap. */
export interface OpeningLoad {
	monitors: { dataSource: Pick<typeof monitorsStore.dataSource, "status"> };
	basemap: Pick<MapContext["basemap"], "failed" | "current" | "select">;
}

/** Why the map can't be shown, or null while nothing has failed. */
export function openingError({ monitors, basemap }: OpeningLoad): string | null {
	if (monitors.dataSource.status.state === "error") return "Couldn't load air monitors.";
	return basemap.failed ? "Couldn't load the map." : null;
}

/** Loads again what failed, and only that: the other part may be loaded, or still on its way. */
export function retryOpening({ monitors, basemap }: OpeningLoad): void {
	// Selecting the current basemap loads it again only while it is `failed`.
	if (basemap.failed) basemap.select(basemap.current);
	const { status } = monitors.dataSource;
	if (status.state === "error") status.retry();
}
