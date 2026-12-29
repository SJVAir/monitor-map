import { describe, expect, it, vi } from "vitest";
import { openingError, retryOpening } from "$lib/map/opening-load";

function setup(monitors: "ready" | "loading" | "error", failed: boolean) {
	const retry = vi.fn();
	const select = vi.fn();
	const status =
		monitors === "error"
			? { state: "error" as const, error: new Error("x"), retry }
			: { state: monitors };
	const load = {
		monitors: { dataSource: { status } },
		basemap: { failed, current: "streets-v4", select }
	};
	return { load, retry, select };
}

describe("openingError", () => {
	it.each([
		["error", false, "Couldn't load air monitors."],
		["error", true, "Couldn't load air monitors."],
		["ready", true, "Couldn't load the map."],
		["loading", true, "Couldn't load the map."],
		["ready", false, null],
		["loading", false, null]
	] as const)("monitors %s, basemap failed %s: %s", (monitors, failed, message) => {
		expect(openingError(setup(monitors, failed).load)).toBe(message);
	});
});

describe("retryOpening", () => {
	it.each([
		["error", true],
		["error", false],
		["ready", true],
		["loading", true]
	] as const)("retries only what failed: monitors %s, basemap failed %s", (monitors, failed) => {
		const { load, retry, select } = setup(monitors, failed);
		retryOpening(load);
		expect(retry).toHaveBeenCalledTimes(monitors === "error" ? 1 : 0);
		expect(select.mock.calls).toEqual(failed ? [["streets-v4"]] : []);
	});
});
