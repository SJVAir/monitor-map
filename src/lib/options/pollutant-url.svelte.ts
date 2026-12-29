import { untrack } from "svelte";
import { on } from "svelte/events";
import { searchParams } from "sv-router";
import type { MonitorMapRouterApi } from "$lib/router-context";
import {
	applyPollutantSelection,
	currentSelection,
	parsePollutantParam,
	type PollutantSelection,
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
 *
 * `onstep` hears of each pollutant the person went Back or Forward to, once the map shows it: that
 * is their own choice, so the map saves it. A link's pollutant is not, and isn't reported.
 */
export function syncPollutantUrl(
	route: Pick<MonitorMapRouterApi["route"], "pathname">,
	{ manager, options }: SyncTargets,
	onstep?: (selection: PollutantSelection) => void
): void {
	// The address of the latest Back or Forward: only those fire `popstate`, not a link or a menu
	// change. An address rather than a flag, because a link followed before Back's page has loaded
	// is not that step.
	let steppedTo: string | null = null;
	$effect(() => on(window, "popstate", () => (steppedTo = location.href)));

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
		const changed = untrack(() => {
			if (currentSelection(manager.pollutant, options.monitorsOn) === selection) return false;
			applyPollutantSelection(selection, { manager, options });
			return true;
		});
		// In a task of its own: the router's `popstate` listener was added first, so this effect can
		// run before the listener above. By then both have run.
		const address = location.href;
		const timer = setTimeout(() => {
			if (changed && steppedTo === address) onstep?.(selection);
			steppedTo = null;
		});
		return () => clearTimeout(timer);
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
