import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flushSync } from "svelte";
import { syncPlugins, type PluginFactories } from "$lib/map/sync-plugins.svelte.js";
import type { MapPlugin } from "@sjvair/map-sdk";
import { mapOptions, monitorsDisplay } from "$lib/options/option-values.svelte.js";
import { wantedPlugins } from "$lib/options/plugin-order";
import { fakeMap, inEffectRoot, type FakeMap } from "./fake-map.svelte.js";
import { OPTION_DEFAULTS } from "../fixtures/option-defaults";

const plugin = (id: string) => ({ id }) as unknown as MapPlugin;
// As MonitorMapLayout splits them: a clustered layer in a call of its own, rebuilt by its own key.
const monitorsFactories: PluginFactories = {
	wind: () => plugin("wind"),
	monitors: () => ({ plugin: plugin("monitors"), options: { selectionMode: "single" } })
};
const sprayFactories: PluginFactories = { "spray-notices": () => plugin("spray-notices") };

let fake: FakeMap;
let stop: (() => void) | undefined;

function start(target: FakeMap = fakeMap()) {
	fake = target;
	stop = inEffectRoot(() => {
		const wanted = () => wantedPlugins(mapOptions, monitorsDisplay.monitorsOn, "pm25");
		syncPlugins(target.map, wanted, monitorsFactories, () => mapOptions["clustered:monitors"]);
		syncPlugins(target.map, wanted, sprayFactories, () => mapOptions["clustered:sprayNotices"]);
	});
	flushSync();
}

describe("syncPlugins", () => {
	beforeEach(() => {
		// Every key goes, so one a test added can't reach the next.
		for (const key of Object.keys(mapOptions)) delete mapOptions[key];
		Object.assign(mapOptions, OPTION_DEFAULTS, { fireAndSmoke: false });
		monitorsDisplay.monitorsOn = true;
	});

	afterEach(() => {
		stop?.();
		stop = undefined;
	});

	it("adds the wanted plugins that have a factory, with their options", () => {
		mapOptions.fireAndSmoke = true; // wanted, but no factory yet: skipped
		start();
		expect(fake.ids()).toEqual(["monitors"]);
		expect(fake.added[0].options).toEqual({ selectionMode: "single", before: undefined });
	});

	it("adds a plugin below the first present plugin above it", () => {
		start();
		mapOptions.wind = true;
		flushSync();
		expect(fake.ids()).toEqual(["wind", "monitors"]);
		expect(fake.added.at(-1)?.plugin.id).toBe("wind");
		expect(fake.added.at(-1)?.options?.before).toBe("monitors");
	});

	it("adds spray notices below the monitors and rebuilds them with the clusters", () => {
		mapOptions.sprayNotices = true;
		start();
		expect(fake.ids()).toEqual(["spray-notices", "monitors"]);
		mapOptions["clustered:sprayNotices"] = false;
		flushSync();
		expect(fake.removed).toContain("spray-notices");
		expect(fake.ids()).toEqual(["spray-notices", "monitors"]);
	});

	it("rebuilds only the layer whose cluster switch changed", () => {
		mapOptions.sprayNotices = true;
		start();
		mapOptions["clustered:sprayNotices"] = false;
		flushSync();
		expect(fake.removed).toEqual(["spray-notices"]);
		expect(fake.ids()).toEqual(["spray-notices", "monitors"]);
	});

	it("removes a plugin that is no longer wanted", () => {
		mapOptions.wind = true;
		start();
		mapOptions.wind = false;
		flushSync();
		expect(fake.removed).toEqual(["wind"]);
		expect(fake.ids()).toEqual(["monitors"]);
	});

	it("rebuilds present plugins with a fresh object when a dep changes", () => {
		start();
		const first = fake.map.plugins[0];
		mapOptions["clustered:monitors"] = false;
		flushSync();
		expect(fake.removed).toEqual(["monitors"]);
		expect(fake.ids()).toEqual(["monitors"]);
		expect(fake.map.plugins[0]).not.toBe(first);
		expect(fake.added.at(-1)?.options?.selectionMode).toBe("single");
	});

	it("does not rebuild for an option change that leaves the wanted set as it is", () => {
		start();
		mapOptions["weatherStations:reading"] = "humidity"; // no plugin here reads it
		flushSync();
		expect(fake.removed).toEqual([]);
		expect(fake.added).toHaveLength(1);
	});

	it("adds the same set to a new map after a remount", () => {
		mapOptions.wind = true;
		start();
		const before = fake.ids();
		stop?.();
		start(fakeMap());
		expect(fake.ids()).toEqual(before);
		expect(fake.ids()).toEqual(["wind", "monitors"]);
	});
});
