import { describe, expect, it } from "vitest";
import type { OptionsPreset } from "@sjvair/map-sdk";
import { carrySaved } from "$lib/settings/carry";

// In the browser project because map-sdk's main entry (carryClustered) loads the map engine's CSS,
// which Node can't import.

const preset: OptionsPreset = {
	groups: [],
	defaults: {
		"clustered:monitors": true,
		"clustered:sprayNotices": true,
		"clustered:ev": true,
		"ev:lvl2": false,
		"ev:lvl3": false,
		wind: false
	}
};

describe("carrySaved", () => {
	it("turns a saved clustered into every layer's switch", () => {
		expect(carrySaved({ clustered: false }, preset)).toEqual({
			"clustered:monitors": false,
			"clustered:sprayNotices": false,
			"clustered:ev": false
		});
	});

	it("keeps a layer's own saved switch over the old one", () => {
		expect(carrySaved({ clustered: false, "clustered:ev": true }, preset)).toEqual({
			"clustered:monitors": false,
			"clustered:sprayNotices": false,
			"clustered:ev": true
		});
	});

	it("keeps the EV levels a person saw with EV Chargers on", () => {
		expect(carrySaved({ evStations: true, "ev:lvl3": false }, preset)).toEqual({
			"ev:lvl2": true,
			"ev:lvl3": false
		});
	});

	it("turns both EV levels off when EV Chargers was off", () => {
		expect(carrySaved({ evStations: false, "ev:lvl2": true }, preset)).toEqual({
			"ev:lvl2": false,
			"ev:lvl3": false
		});
	});

	it("leaves an entry with nothing to carry as it is, a 5.4 entry's levels included", () => {
		expect(carrySaved({ wind: true, "ev:lvl2": false, "ev:lvl3": true }, preset)).toEqual({
			wind: true,
			"ev:lvl2": false,
			"ev:lvl3": true
		});
	});

	it("doesn't change the entry it is given", () => {
		const entry = { clustered: false, evStations: true };
		carrySaved(entry, preset);
		expect(entry).toEqual({ clustered: false, evStations: true });
	});
});
