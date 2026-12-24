import { describe, expect, it } from "vitest";
import { beforeId, DRAW_ORDER, wantedPlugins } from "$lib/options/plugin-order";
import type { OptionValues } from "@sjvair/map-sdk";
import { OPTION_DEFAULTS } from "../fixtures/option-defaults";

function options(overrides: OptionValues = {}): OptionValues {
	return { ...OPTION_DEFAULTS, ...overrides };
}

describe("DRAW_ORDER", () => {
	it("lists the plugins bottom to top", () => {
		expect([...DRAW_ORDER]).toEqual([
			"wind",
			"hms-smoke",
			"methane-plumes",
			"hms-fire",
			"spray-notices",
			"collocation-sites",
			"monitors",
			"weather-stations",
			"ev-l2",
			"ev-l3"
		]);
	});
});

describe("beforeId", () => {
	it("is the first present plugin above the key", () => {
		expect(beforeId("hms-smoke", new Set(["monitors", "wind"]))).toBe("monitors");
		expect(beforeId("wind", new Set(["hms-fire", "monitors"]))).toBe("hms-fire");
	});

	it("is undefined when nothing above is present", () => {
		expect(beforeId("ev-l3", new Set(["monitors"]))).toBeUndefined();
		expect(beforeId("monitors", new Set(["wind", "hms-smoke"]))).toBeUndefined();
	});
});

describe("wantedPlugins", () => {
	it("is smoke, fire and monitors with the defaults", () => {
		expect(wantedPlugins(options(), true, "pm25")).toEqual(
			new Set(["hms-smoke", "hms-fire", "monitors"])
		);
	});

	it("draws collocation sites only for PM2.5 while monitors are on", () => {
		const on = options({ collocationSites: true });
		expect(wantedPlugins(on, true, "pm25").has("collocation-sites")).toBe(true);
		expect(wantedPlugins(on, true, "o3").has("collocation-sites")).toBe(false);
		const off = wantedPlugins(on, false, "pm25");
		expect(off.has("collocation-sites")).toBe(false);
		expect(off.has("monitors")).toBe(false);
	});

	it("draws each EV level that is on", () => {
		const wanted = wantedPlugins(options({ "ev:lvl3": true, "ev:lvl2": false }), true, "pm25");
		expect(wanted.has("ev-l2")).toBe(false);
		expect(wanted.has("ev-l3")).toBe(true);
		const off = wantedPlugins(options({ "ev:lvl2": false, "ev:lvl3": false }), true, "pm25");
		expect(off.has("ev-l2") || off.has("ev-l3")).toBe(false);
	});

	it("drops both HMS plugins with Fire & Smoke off", () => {
		const wanted = wantedPlugins(options({ fireAndSmoke: false }), true, "pm25");
		expect(wanted.has("hms-smoke") || wanted.has("hms-fire")).toBe(false);
	});

	it("adds wind while it is on", () => {
		expect(wantedPlugins(options({ wind: true }), true, "pm25").has("wind")).toBe(true);
	});

	it("adds weather stations while they are on, even with monitors off", () => {
		expect(
			wantedPlugins(options({ weatherStations: true }), true, "pm25").has("weather-stations")
		).toBe(true);
		expect(
			wantedPlugins(options({ weatherStations: true }), false, null).has("weather-stations")
		).toBe(true);
		expect(wantedPlugins(options(), true, "pm25").has("weather-stations")).toBe(false);
	});

	it("draws weather stations above wind and monitors, below EV", () => {
		expect(beforeId("wind", new Set(["weather-stations"]))).toBe("weather-stations");
		expect(beforeId("monitors", new Set(["weather-stations", "ev-l2"]))).toBe("weather-stations");
		expect(beforeId("weather-stations", new Set(["monitors", "ev-l3"]))).toBe("ev-l3");
	});

	it("adds methane plumes only while the row is on, even with monitors off", () => {
		const on = options({ methanePlumes: true });
		expect(wantedPlugins(on, true, "pm25").has("methane-plumes")).toBe(true);
		expect(wantedPlugins(on, false, null).has("methane-plumes")).toBe(true);
		expect(wantedPlugins(options(), true, "pm25").has("methane-plumes")).toBe(false);
	});

	it("adds spray notices only while the row is on", () => {
		expect(wantedPlugins(options({ sprayNotices: true }), true, "pm25").has("spray-notices")).toBe(
			true
		);
		expect(wantedPlugins(options({ sprayNotices: true }), false, null).has("spray-notices")).toBe(
			true
		);
		expect(wantedPlugins(options({ sprayNotices: false }), true, "pm25").has("spray-notices")).toBe(
			false
		);
		expect(wantedPlugins(options(), true, "pm25").has("spray-notices")).toBe(false);
	});

	it("draws spray notices under the monitors", () => {
		expect(beforeId("spray-notices", new Set(["monitors", "ev-l2"]))).toBe("monitors");
		expect(beforeId("hms-fire", new Set(["spray-notices", "monitors"]))).toBe("spray-notices");
	});
});
