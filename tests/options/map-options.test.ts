import { beforeEach, describe, expect, it, vi } from "vitest";

type Mod = typeof import("$lib/options/option-values.svelte");
let m: Mod;

beforeEach(async () => {
	vi.resetModules();
	m = await import("$lib/options/option-values.svelte");
});

const DEFAULTS = { wind: false, clustered: true, "ev:lvl2": true };

function targets() {
	return {
		manager: { setPollutant: vi.fn() },
		basemap: { select: vi.fn() },
		weather: { setReading: vi.fn() }
	};
}

describe("typeOn", () => {
	it("counts a missing type as on", () => {
		expect(m.typeOn({}, "newtype")).toBe(true);
		expect(m.typeOn({ "type:airnow": false }, "airnow")).toBe(false);
	});
});

describe("initMapOptions", () => {
	it("fills missing keys and keeps existing values", () => {
		m.mapOptions.wind = true;
		m.initMapOptions(DEFAULTS);
		expect(m.mapOptions.wind).toBe(true);
		expect(m.mapOptions.clustered).toBe(true);
	});

	it("leaves the pollutant to the monitors manager", () => {
		m.initMapOptions({ pollutant: "o3", wind: false });
		expect("pollutant" in m.mapOptions).toBe(false);
		expect(m.mapOptions.wind).toBe(false);
	});
});

describe("applyOptionChange", () => {
	it("routes pollutant through the manager and monitorsOn", () => {
		const t = targets();
		m.applyOptionChange({ pollutant: "none" }, ["pollutant"], t);
		expect(m.monitorsDisplay.monitorsOn).toBe(false);
		expect(t.manager.setPollutant).not.toHaveBeenCalled();
		m.applyOptionChange({ pollutant: "o3" }, ["pollutant"], t);
		expect(t.manager.setPollutant).toHaveBeenCalledWith("o3");
		expect(m.monitorsDisplay.monitorsOn).toBe(true);
		expect("pollutant" in m.mapOptions).toBe(false);
	});

	it("ignores an invalid pollutant", () => {
		const t = targets();
		m.applyOptionChange({ pollutant: "co2" }, ["pollutant"], t);
		expect(t.manager.setPollutant).not.toHaveBeenCalled();
		expect(m.monitorsDisplay.monitorsOn).toBe(true);
	});

	it("selects and stores a changed basemap", () => {
		const t = targets();
		m.applyOptionChange({ basemap: "satellite" }, ["basemap"], t);
		expect(t.basemap.select).toHaveBeenCalledWith("satellite");
		expect(m.mapOptions.basemap).toBe("satellite");
	});

	it("writes every key of a reset-shaped change", () => {
		const t = targets();
		const next = {
			...DEFAULTS,
			basemap: "streets",
			pollutant: "pm25",
			"weatherStations:reading": "temperature"
		};
		m.applyOptionChange(next, Object.keys(next), t);
		for (const [key, value] of Object.entries(DEFAULTS)) {
			expect(m.mapOptions[key]).toBe(value);
		}
		expect(m.mapOptions.basemap).toBe("streets");
		expect(t.manager.setPollutant).toHaveBeenCalledWith("pm25");
		expect(t.weather.setReading).toHaveBeenCalledWith("temperature");
	});

	it("passes a reading to the weather store, even with the layer off", () => {
		const t = targets();
		m.applyOptionChange(
			{ weatherStations: false, "weatherStations:reading": "humidity" },
			["weatherStations:reading"],
			t
		);
		expect(t.weather.setReading).toHaveBeenCalledWith("humidity");
		expect(m.mapOptions["weatherStations:reading"]).toBe("humidity");
	});

	it("ignores a reading the store doesn't have", () => {
		const t = targets();
		m.applyOptionChange({ "weatherStations:reading": "pressure" }, ["weatherStations:reading"], t);
		expect(t.weather.setReading).not.toHaveBeenCalled();
	});
});

describe("toolbarValues", () => {
	it("maps the pollutant selection", () => {
		expect(m.toolbarValues("pm25", false, "pm25").pollutant).toBe("none");
		expect(m.toolbarValues(null, true, "pm25").pollutant).toBe("pm25");
	});
});

describe("bindBasemap", () => {
	it("resets the basemap on remount but keeps other values", () => {
		m.mapOptions.wind = true;
		m.mapOptions.basemap = "x";
		m.bindBasemap({ defaultId: "streets", onFallback: () => () => {} });
		expect(m.mapOptions.wind).toBe(true);
		expect(m.mapOptions.basemap).toBe("streets");
	});

	it("keeps the basemap with keep: takes what the map resolved, selects nothing", () => {
		m.mapOptions.basemap = "streets-dark";
		const select = vi.fn();
		const basemap = {
			defaultId: "streets",
			current: "streets-dark-v4",
			select,
			onFallback: () => () => {}
		};
		m.bindBasemap(basemap, true);
		// Selected at setup (selectSessionBasemap), before the GL map exists.
		expect(select).not.toHaveBeenCalled();
		expect(m.mapOptions.basemap).toBe("streets-dark-v4");
	});

	it("follows a fallback and returns the unsubscribe", () => {
		const off = vi.fn();
		let handler: (id: string) => void = () => {};
		const un = m.bindBasemap({
			defaultId: "satellite",
			onFallback: (h) => ((handler = h), off)
		});
		handler("streets");
		expect(m.mapOptions.basemap).toBe("streets");
		expect(un).toBe(off);
	});
});

describe("selectSessionBasemap", () => {
	it("selects the session's basemap on a remount with saving on", () => {
		m.mapOptions.basemap = "streets-dark";
		const select = vi.fn();
		m.selectSessionBasemap({ select }, true);
		expect(select).toHaveBeenCalledWith("streets-dark");
	});

	it("selects nothing with saving off", () => {
		m.mapOptions.basemap = "streets-dark";
		const select = vi.fn();
		m.selectSessionBasemap({ select }, false);
		expect(select).not.toHaveBeenCalled();
	});

	it("selects nothing before there is a basemap value", () => {
		const select = vi.fn();
		m.selectSessionBasemap({ select }, true);
		expect(select).not.toHaveBeenCalled();
	});
});
