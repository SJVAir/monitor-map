import { describe, expect, it } from "vitest";
import type { OptionsPreset } from "@sjvair/map-sdk";
import { LEGEND_COLLAPSED_KEY, pruneSaved } from "../../src/lib/settings/prune";

const same = (id: string) => id;

function preset(
	defaults: OptionsPreset["defaults"],
	rows: OptionsPreset["groups"][number]["rows"]
) {
	return { defaults, groups: [{ id: "g", label: "G", rows }] } satisfies OptionsPreset;
}

const wind = { kind: "checkbox", id: "wind", label: "Wind" } as const;
const choices = (...values: string[]) => values.map((value) => ({ value, label: value }));

describe("pruneSaved", () => {
	it("drops keys not in the defaults", () => {
		const p = preset({ wind: false }, [wind]);
		expect(pruneSaved({ gone: true, wind: true }, p, same)).toEqual({ wind: true });
	});

	it("drops a checkbox value that is not a boolean", () => {
		expect(pruneSaved({ wind: "yes" }, preset({ wind: false }, [wind]), same)).toEqual({});
	});

	it("checks a radio value against its choices", () => {
		const p = preset({ pollutant: "pm25" }, [
			{ kind: "radio", id: "pollutant", choices: choices("pm25", "o3", "none") }
		]);
		expect(pruneSaved({ pollutant: "co" }, p, same)).toEqual({});
		expect(pruneSaved({ pollutant: "none" }, p, same)).toEqual({ pollutant: "none" });
	});

	it("keeps a well-formed pollutant the pollutant row doesn't offer", () => {
		const p = preset({ pollutant: "pm25" }, [
			{ kind: "radio", id: "pollutant", choices: choices("pm25", "none") }
		]);
		expect(pruneSaved({ pollutant: "o3" }, p, same)).toEqual({ pollutant: "o3" });
		expect(pruneSaved({ pollutant: "pm10" }, p, same)).toEqual({});
	});

	it("accepts a choice's matches", () => {
		const p = preset({ r: "a" }, [
			{ kind: "radio", id: "r", choices: [{ value: "a", label: "A", matches: ["a2"] }] }
		]);
		expect(pruneSaved({ r: "a2" }, p, same)).toEqual({ r: "a2" });
	});

	it("drops a select value no choice offers", () => {
		const p = preset({ "weatherStations:reading": "temperature" }, [
			{
				kind: "select",
				id: "weatherStations:reading",
				label: "Reading",
				choices: choices("temperature", "humidity")
			}
		]);
		expect(pruneSaved({ "weatherStations:reading": "pressure" }, p, same)).toEqual({});
	});

	it("keeps a value with no row built when its type matches the default", () => {
		const p = preset({ collocationSites: false }, []);
		expect(pruneSaved({ collocationSites: true }, p, same)).toEqual({ collocationSites: true });
	});

	it("drops a value with no row built when its type differs from the default", () => {
		const p = preset({ collocationSites: false }, []);
		expect(pruneSaved({ collocationSites: "x" }, p, same)).toEqual({});
	});

	it("checks the children of a checkbox", () => {
		const p = preset({ evStations: false, "ev:lvl3": true }, [
			{
				kind: "checkbox",
				id: "evStations",
				label: "EV",
				children: [{ kind: "checkbox", id: "ev:lvl3", label: "L3" }]
			}
		]);
		expect(pruneSaved({ "ev:lvl3": false }, p, same)).toEqual({ "ev:lvl3": false });
		expect(pruneSaved({ "ev:lvl3": "no" }, p, same)).toEqual({});
	});

	it("checks the children of a group row", () => {
		const p = preset({ a: true }, [
			{
				kind: "group",
				id: "grp",
				label: "Grp",
				children: [{ kind: "checkbox", id: "a", label: "A" }]
			}
		]);
		expect(pruneSaved({ a: "x" }, p, same)).toEqual({});
	});

	it("resolves the basemap and requires a string", () => {
		const p = preset({ basemap: "streets-v4" }, [
			{ kind: "select", id: "basemap", label: "Basemap", choices: choices("streets-v4") }
		]);
		const resolve = () => "streets-v4-dark";
		expect(pruneSaved({ basemap: "streets-v2-dark" }, p, resolve)).toEqual({
			basemap: "streets-v4-dark"
		});
		expect(pruneSaved({ basemap: true }, p, resolve)).toEqual({});
	});

	it("does not mutate its input", () => {
		const saved = { gone: true, wind: true };
		pruneSaved(saved, preset({ wind: false }, [wind]), same);
		expect(saved).toEqual({ gone: true, wind: true });
	});

	it("keeps the legend's saved state, which is no toolbar row", () => {
		const p = preset({ wind: false }, [wind]);
		expect(LEGEND_COLLAPSED_KEY).toBe("legend:collapsed");
		expect(pruneSaved({ "legend:collapsed": true }, p, same)).toEqual({ "legend:collapsed": true });
		expect(pruneSaved({ "legend:collapsed": false }, p, same)).toEqual({
			"legend:collapsed": false
		});
	});

	it("drops a legend state that is not a boolean", () => {
		const p = preset({ wind: false }, [wind]);
		expect(pruneSaved({ "legend:collapsed": "yes" }, p, same)).toEqual({});
	});
});
