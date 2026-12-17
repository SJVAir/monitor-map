import { carryClustered, type OptionsPreset } from "@sjvair/map-sdk";
import type { SavedValues } from "./entry";

/** The EV levels, which 5.3 showed under an `evStations` switch of their own. */
const EV_LEVELS = ["ev:lvl2", "ev:lvl3"] as const;

/**
 * Turns an entry saved by 5.3 or earlier into today's keys; returns a new object. Marker Clusters'
 * one `clustered` becomes each layer's `clustered:<id>` (map-sdk's `carryClustered`; a layer's own
 * saved switch wins). `evStations` becomes the levels a person saw: each level is on only if EV
 * Chargers was on and the level was (a level unsaved was on). An entry without `evStations` is left
 * alone: 5.3 showed the levels only while EV Chargers was on, so it saved `evStations` with them.
 */
export function carrySaved(entry: SavedValues, preset: OptionsPreset): SavedValues {
	// The key passed explicitly: map-sdk finds it by shape otherwise, and EV Chargers is a group too.
	const next = carryClustered(entry, preset, "clustered") as SavedValues;
	if (!("evStations" in next)) return next === entry ? { ...entry } : next;
	const carried: SavedValues = { ...next };
	const on = carried.evStations === true;
	delete carried.evStations;
	for (const level of EV_LEVELS) carried[level] = on && carried[level] !== false;
	return carried;
}
