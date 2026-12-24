import { expect, it } from "vitest";
import type { MethanePlumesStore } from "@sjvair/map-sdk/stores";
import { mapMethanePlumesPlugin } from "$lib/methane-plumes/methane-plumes-plugin";

const store = {
	dataSource: {
		status: { state: "ready" },
		scale: null,
		features: { type: "FeatureCollection", features: [] }
	},
	meta: null
} as unknown as MethanePlumesStore;

it("is a layer that leaves clicked plumes to the popup", () => {
	const plugin = mapMethanePlumesPlugin(store, {
		layerLabel: "Methane Plumes",
		showsTooltip: (refKey) => refKey !== "open"
	});
	expect(plugin.id).toBe("methane-plumes");
	expect(plugin.label).toBe("Methane Plumes");
	expect(plugin.selectable).toBe(false);
	expect(plugin.tooltipOnTouch).toBe(false);
	expect(plugin.showsTooltip?.("open")).toBe(false);
	expect(plugin.showsTooltip?.("other")).toBe(true);
});
