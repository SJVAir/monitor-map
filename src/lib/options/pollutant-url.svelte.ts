import { untrack } from "svelte";
import { searchParams } from "sv-router";
import type { MonitorMapRouterApi } from "$lib/router-context";
import {
	applyPollutantSelection,
	currentSelection,
	parsePollutantParam,
	type PollutantTargets
} from "./pollutant-param";

interface SyncTargets extends PollutantTargets {
	manager: PollutantTargets["manager"] & {
		readonly initialized: boolean;
		readonly pollutant: string | null;
	};
}

/**
 * Keeps the toolbar's pollutant (pm25 / o3 / none) and the "pollutant" URL param in sync, both
 * directions. Call it while a component is being set up.
 */
export function syncPollutantUrl(
	route: Pick<MonitorMapRouterApi["route"], "pathname">,
	{ manager, options }: SyncTargets
): void {
	// init() only seeds the pollutant on the store's first-ever initialization; this effect applies
	// a later "?pollutant=" change (e.g. navigating in from elsewhere, or back/forward) to an
	// already-running map. It reads `searchParams`, not `route.search`: sv-router updates the latter
	// only when it navigates, so after a menu change it still held the old pollutant, and Back to
	// that pollutant looked like no change and was undone.
	$effect(() => {
		const selection = parsePollutantParam(searchParams.get("pollutant"));
		if (!manager.initialized || !selection) return;
		// Read current state via untrack: this effect must only react to the URL changing. Tracking
		// state here would make a UI-driven change re-trigger this effect before the effect below
		// syncs the URL, so it would see the stale URL and revert the user's change.
		untrack(() => {
			if (currentSelection(manager.pollutant, options.monitorsOn) !== selection) {
				applyPollutantSelection(selection, { manager, options });
			}
		});
	});

	// ...and the reverse: reflect UI-driven changes back to the URL.
	$effect(() => {
		// Back changes the browser's address at once, but the router only swaps the page once it has
		// loaded. Until then the address belongs to the page being opened, not to the map.
		if (!isAddressOf(route.pathname)) return;
		const selection = currentSelection(manager.pollutant, options.monitorsOn);
		const inUrl = searchParams.get("pollutant");
		if (!selection || inUrl === selection) return;
		// A change of pollutant is a step Back can undo. Filling in an address without a pollutant the
		// map knows is not: as an entry of its own, Back would land on the old address, which would be
		// filled in again, and nobody could leave the map.
		searchParams.set("pollutant", selection, { replace: parsePollutantParam(inUrl) === null });
	});
}

/** Whether the browser is at the router's `pathname`, which leaves out a router's base (or `#`). */
function isAddressOf(pathname: string): boolean {
	return location.pathname.endsWith(pathname) || location.hash.endsWith(pathname);
}
