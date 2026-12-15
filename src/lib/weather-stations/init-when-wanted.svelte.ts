import { untrack } from "svelte";
import type { WeatherStationsStore } from "@sjvair/map-sdk/stores";

/**
 * Calls `store.init()` the first time `isOn()` is true, and never again in this effect's life, so
 * remounting the layout or toggling the layer keeps the store and its chosen reading. A failed
 * init is logged, never thrown. Call during component setup.
 */
export function initWhenWanted(store: Pick<WeatherStationsStore, "init">, isOn: () => boolean) {
	let started = false;
	$effect(() => {
		if (started || !isOn()) return;
		started = true;
		untrack(() => {
			store.init().catch((error: unknown) => {
				console.error("Weather stations failed to load:", error);
			});
		});
	});
}

/**
 * Polls while `isOn()` is true and pauses while it is false. Resuming is a no-op before the store
 * is initialized or while it polls, and pausing is idempotent. Call during component setup.
 */
export function pollWhenWanted(
	store: Pick<WeatherStationsStore, "resumeAutoUpdate" | "pauseAutoUpdate">,
	isOn: () => boolean
) {
	$effect(() => {
		const on = isOn();
		untrack(() => (on ? store.resumeAutoUpdate() : store.pauseAutoUpdate()));
	});
}
