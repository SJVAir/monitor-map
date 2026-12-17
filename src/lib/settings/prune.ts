import type { OptionRow, OptionsPreset } from "@sjvair/map-sdk";
import { parsePollutantParam } from "../options/pollutant-param";
import type { SavedValues } from "./entry";

/**
 * The legend card's saved state: `true` when the person folded it. Not a toolbar row, so it has no
 * default; the legend is open without it.
 */
export const LEGEND_COLLAPSED_KEY = "legend:collapsed";

function collectRows(rows: OptionRow[], found: Map<string, OptionRow>) {
	for (const row of rows) {
		if (row.kind === "checkbox" || row.kind === "radio" || row.kind === "select") {
			found.set(row.id, row);
		}
		if (row.kind === "checkbox" || row.kind === "group") {
			if (row.children) collectRows(row.children, found);
		}
	}
}

function offers(row: OptionRow & { kind: "radio" | "select" }, value: string): boolean {
	return row.choices.some((choice) => choice.value === value || choice.matches?.includes(value));
}

/**
 * Drops the saved values the toolbar no longer offers; returns a new object. The pollutant is
 * checked for shape only (`pm25`, `o3` or `none`), never against the pollutant row: a metadata
 * answer that leaves it out once would drop it for good, and the monitors store already falls back
 * to the server's default for a pollutant it doesn't list. The legend's state
 * (`LEGEND_COLLAPSED_KEY`) stays if it's a boolean.
 */
export function pruneSaved(
	saved: SavedValues,
	preset: OptionsPreset,
	resolveBasemap: (id: string) => string,
	basemapKey = "basemap"
): SavedValues {
	const rows = new Map<string, OptionRow>();
	for (const group of preset.groups) collectRows(group.rows, rows);

	const kept: SavedValues = {};
	for (const [key, value] of Object.entries(saved)) {
		if (key === "pollutant") {
			if (parsePollutantParam(value)) kept[key] = value;
			continue;
		}
		if (key === LEGEND_COLLAPSED_KEY) {
			if (typeof value === "boolean") kept[key] = value;
			continue;
		}
		if (!(key in preset.defaults)) continue;
		if (key === basemapKey) {
			if (typeof value === "string") kept[key] = resolveBasemap(value);
			continue;
		}
		const row = rows.get(key);
		if (!row) {
			if (typeof value === typeof preset.defaults[key]) kept[key] = value;
		} else if (row.kind === "checkbox") {
			if (typeof value === "boolean") kept[key] = value;
		} else if (row.kind === "radio" || row.kind === "select") {
			if (typeof value === "string" && offers(row, value)) kept[key] = value;
		}
	}
	return kept;
}
