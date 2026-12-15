import type { MonitorsPollutant } from "$lib/monitors/types";

/**
 * What the Pollutant menu shows. "none" is not a monitorsManager.pollutant value — it means
 * the monitors plugin is off while the manager keeps its last real pollutant.
 */
export type PollutantSelection = MonitorsPollutant | "none";

export interface PollutantTargets {
	manager: { setPollutant(pollutant: MonitorsPollutant): void };
	options: { monitorsOn: boolean };
}

export function parsePollutantParam(value: unknown): PollutantSelection | null {
	return value === "pm25" || value === "o3" || value === "none" ? value : null;
}

/** The selection the map opens on: the URL's `?pollutant=`, else the saved one, else null. */
export function startupSelection(urlParam: unknown, saved: unknown): PollutantSelection | null {
	return parsePollutantParam(urlParam) ?? parsePollutantParam(saved);
}

/**
 * The selection a layout mount opens on. The saved pollutant counts only on the mount that applies
 * the entry (the saved key isn't `appliedKey` yet): a remount with the same person keeps the
 * session's state, which a URL-driven change may have moved away from what's saved.
 */
export function mountSelection(
	urlParam: unknown,
	saved: { key: string; read(): Record<string, unknown> } | null,
	appliedKey: string | null
): PollutantSelection | null {
	const applying = saved !== null && saved.key !== appliedKey;
	return startupSelection(urlParam, applying ? saved.read().pollutant : undefined);
}

/** A pollutant the map can show, or null. */
export function asPollutant(value: unknown): MonitorsPollutant | null {
	return value === "pm25" || value === "o3" ? value : null;
}

export function currentSelection(
	pollutant: string | null,
	monitorsOn: boolean
): PollutantSelection | null {
	return monitorsOn ? asPollutant(pollutant) : "none";
}

export function applyPollutantSelection(
	selection: PollutantSelection,
	targets: PollutantTargets
): void {
	if (selection === "none") {
		targets.options.monitorsOn = false;
		return;
	}
	targets.manager.setPollutant(selection);
	targets.options.monitorsOn = true;
}
