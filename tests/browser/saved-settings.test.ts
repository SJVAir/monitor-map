import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "vitest/browser";
import type { OptionValues } from "@sjvair/map-sdk";
import "../../src/app.css";
import { mapOptions, monitorsDisplay } from "$lib/options/option-values.svelte.js";
import { serializeEntry, type SavedValues } from "$lib/settings/entry";
import { ANON_KEY, settingsKey } from "$lib/settings/key";
import { appliedSettings, createSavedSettings } from "$lib/settings/saved-settings.svelte.js";
import type { SettingsStorage } from "$lib/settings/storage";
import { currentUser, monitorMapUserChanged } from "$lib/user.svelte.js";
import ToolbarHarness from "./ToolbarHarness.svelte";
import { parkPointer } from "./park-pointer";

const USER_7 = { is_authenticated: true, id: "7" };
const USER_8 = { is_authenticated: true, id: "8" };

function setUser(user: object | undefined) {
	(globalThis as { USER?: unknown }).USER = user;
	monitorMapUserChanged();
}

function memoryStorage(initial: Record<string, SavedValues> = {}) {
	const items = new Map<string, string>(
		Object.entries(initial).map(([key, values]) => [key, serializeEntry(values)])
	);
	const storage = {
		getItem: vi.fn((key: string) => items.get(key) ?? null),
		setItem: vi.fn((key: string, value: string) => void items.set(key, value)),
		removeItem: vi.fn((key: string) => void items.delete(key))
	} satisfies SettingsStorage;
	return { storage, items };
}

function valuesAt(items: Map<string, string>, key: string): unknown {
	const raw = items.get(key);
	return raw === undefined ? undefined : JSON.parse(raw).values;
}

/** The module state a fresh page starts with: what's in mapOptions and which key's entry it holds. */
function resetModuleState() {
	for (const key of Object.keys(mapOptions)) delete mapOptions[key];
	monitorsDisplay.monitorsOn = true;
	appliedSettings.key = null;
	appliedSettings.keys = [];
}

beforeEach(async () => {
	resetModuleState();
	setUser(undefined);
	await page.viewport(1280, 800);
	await parkPointer();
});

afterEach(() => {
	vi.restoreAllMocks();
	setUser(undefined);
});

async function setup(
	initial: Record<string, SavedValues> = {},
	props: {
		metaLoaded?: boolean;
		urlPollutant?: boolean;
		startPollutant?: "pm25" | "o3";
		initialized?: boolean;
		withSaved?: boolean;
		withLegend?: boolean;
	} = {}
) {
	const { storage, items } = memoryStorage(initial);
	const saved = props.withSaved === false ? undefined : createSavedSettings(storage, currentUser);
	const onchanged = vi.fn<(next: OptionValues, changed: string[]) => void>();
	const onreading = vi.fn<(reading: string) => void>();
	const onsetpollutant = vi.fn<(pollutant: "pm25" | "o3") => void>();
	const screen = await render(ToolbarHarness, {
		onchanged,
		onreading,
		onsetpollutant,
		saved,
		metaLoaded: props.metaLoaded,
		urlPollutant: props.urlPollutant,
		startPollutant: props.startPollutant,
		initialized: props.initialized,
		withLegend: props.withLegend
	});
	const triggers = () =>
		Array.from(screen.container.querySelectorAll<HTMLButtonElement>(".mapsdk-options-trigger"));
	const trigger = (label: string) => {
		const found = triggers().find((b) => b.textContent?.trim() === label);
		if (!found) throw new Error(`no trigger "${label}"`);
		return found;
	};
	const legend = () => screen.getByRole("button", { name: "Legend" });
	return {
		screen,
		storage,
		items,
		onchanged,
		onreading,
		onsetpollutant,
		triggers,
		trigger,
		legend
	};
}

describe("saved settings in the toolbar", () => {
	it("applies the saved entry before the defaults", async () => {
		const { screen, onreading, trigger } = await setup({
			[ANON_KEY]: {
				wind: true,
				"type:purpleair": false,
				"weatherStations:reading": "humidity"
			}
		});
		expect(mapOptions.wind).toBe(true);
		expect(mapOptions["type:purpleair"]).toBe(false);
		expect(mapOptions.fireAndSmoke).toBe(true);
		expect(onreading).toHaveBeenCalledWith("humidity");
		await expect.poll(() => trigger("mapsdk_options_overlays")).toBeTruthy();
		trigger("mapsdk_options_overlays").click();
		await expect.element(screen.getByRole("checkbox", { name: "Wind" })).toBeChecked();
	});

	it("opens a saved 5.2 entry without the spray key with the row off", async () => {
		const { screen, trigger } = await setup({ [ANON_KEY]: { wind: true } });
		expect(mapOptions.sprayNotices).toBe(false);
		expect(mapOptions.wind).toBe(true);
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		await expect
			.element(screen.getByRole("checkbox", { name: "mapsdk_spray_notices_row" }))
			.not.toBeChecked();
	});

	it("saves, restores and resets the Methane Plumes row", async () => {
		const first = await setup();
		await expect.poll(() => first.trigger("mapsdk_options_layers")).toBeTruthy();
		first.trigger("mapsdk_options_layers").click();
		await first.screen.getByRole("checkbox", { name: "mapsdk_methane_row" }).click();
		expect(valuesAt(first.items, ANON_KEY)).toEqual({ methanePlumes: true });
		await first.screen.unmount();

		// A new visit: the old value of a key the toolbar no longer has makes the prune store the entry.
		resetModuleState();
		const { screen, items, trigger } = await setup({
			[ANON_KEY]: { methanePlumes: true, gone: true }
		});
		expect(mapOptions.methanePlumes).toBe(true);
		await expect.poll(() => valuesAt(items, ANON_KEY)).toEqual({ methanePlumes: true });

		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		expect(mapOptions.methanePlumes).toBe(false);
		expect(valuesAt(items, ANON_KEY)).toBeUndefined();
	});

	it("keeps a saved type key when the metadata arrives after mount", async () => {
		const { screen, items } = await setup(
			{ [ANON_KEY]: { "type:purpleair": false } },
			{ metaLoaded: false }
		);
		expect(mapOptions["type:purpleair"]).toBe(false);
		await screen.rerender({ metaLoaded: true });
		await expect.poll(() => mapOptions["type:airnow"]).toBe(true);
		expect(mapOptions["type:purpleair"]).toBe(false);
		expect(valuesAt(items, ANON_KEY)).toEqual({ "type:purpleair": false });
	});

	it("carries a 5.3 entry over before the metadata, and saves it after", async () => {
		const { screen, items } = await setup(
			{ [ANON_KEY]: { clustered: false, evStations: true, "ev:lvl3": false } },
			{ metaLoaded: false }
		);
		const carried = {
			"clustered:monitors": false,
			"clustered:sprayNotices": false,
			"clustered:ev": false,
			"ev:lvl2": true,
			"ev:lvl3": false
		};
		expect(mapOptions).toMatchObject(carried);
		expect("clustered" in mapOptions || "evStations" in mapOptions).toBe(false);
		await screen.rerender({ metaLoaded: true });
		await expect.poll(() => valuesAt(items, ANON_KEY)).toEqual(carried);
		expect(mapOptions).toMatchObject(carried);
	});

	it("keeps an EV level turned on before the metadata over a 5.3 entry with EV off", async () => {
		const { screen, items, trigger } = await setup(
			{ [ANON_KEY]: { evStations: false } },
			{ metaLoaded: false }
		);
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		const ev = screen.getByRole("checkbox", { name: "EV Chargers" });
		await expect.element(ev).toBeVisible();
		ev.element()
			.closest(".mapsdk-option-group")!
			.querySelector<HTMLButtonElement>("button")!
			.click();
		await screen.getByRole("checkbox", { name: "Level 2" }).click();
		expect(mapOptions["ev:lvl2"]).toBe(true);
		await screen.rerender({ metaLoaded: true });
		await expect
			.poll(() => valuesAt(items, ANON_KEY))
			.toEqual({ "ev:lvl2": true, "ev:lvl3": false });
		expect(mapOptions["ev:lvl2"]).toBe(true);
	});

	it("puts every cluster switch on and the EV levels off on Reset after a carry", async () => {
		const { screen, items, trigger } = await setup({
			[ANON_KEY]: { clustered: false, evStations: true }
		});
		await expect.poll(() => valuesAt(items, ANON_KEY)).toMatchObject({ "ev:lvl2": true });
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		expect(items.has(ANON_KEY)).toBe(false);
		expect(mapOptions).toMatchObject({
			"clustered:monitors": true,
			"clustered:sprayNotices": true,
			"clustered:ev": true,
			"ev:lvl2": false,
			"ev:lvl3": false
		});
	});

	it("carries the next person's 5.3 entry over on a switch", async () => {
		const { storage } = await setup({
			[ANON_KEY]: { wind: true },
			[settingsKey(USER_8)]: { clustered: false }
		});
		await expect.poll(() => storage.getItem.mock.calls.length).toBeGreaterThan(0);
		setUser(USER_8);
		await expect.poll(() => mapOptions["clustered:monitors"]).toBe(false);
		expect(mapOptions["clustered:sprayNotices"]).toBe(false);
		expect(mapOptions["clustered:ev"]).toBe(false);
		expect("clustered" in mapOptions).toBe(false);
	});

	it("lets a URL pollutant win over the saved one", async () => {
		const { trigger } = await setup({ [ANON_KEY]: { pollutant: "o3" } }, { urlPollutant: true });
		await expect.poll(() => trigger("PM2.5")).toBeTruthy();
	});

	it("lets a URL pollutant win over a saved pm25", async () => {
		const { trigger } = await setup(
			{ [ANON_KEY]: { pollutant: "pm25" } },
			{ urlPollutant: true, startPollutant: "o3" }
		);
		await expect.poll(() => trigger("Ozone")).toBeTruthy();
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		expect(trigger("Ozone")).toBeTruthy();
	});

	it("keeps a URL pollutant when the prune drops a saved one", async () => {
		const { items, trigger } = await setup(
			{ [ANON_KEY]: { pollutant: "pm10", wind: true } },
			{ urlPollutant: true, startPollutant: "o3" }
		);
		await expect.poll(() => valuesAt(items, ANON_KEY)).toEqual({ wind: true });
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		expect(trigger("Ozone")).toBeTruthy();
	});

	it("applies a saved pollutant without a URL one", async () => {
		const { trigger } = await setup({ [ANON_KEY]: { pollutant: "o3" } });
		await expect.poll(() => trigger("Ozone")).toBeTruthy();
	});

	it("sets a saved pollutant on a manager a host already initialized", async () => {
		const { onsetpollutant, trigger } = await setup(
			{ [ANON_KEY]: { pollutant: "o3" } },
			{ initialized: true, startPollutant: "pm25" }
		);
		expect(onsetpollutant).toHaveBeenCalledWith("o3");
		await expect.poll(() => trigger("Ozone")).toBeTruthy();
	});

	it("leaves an initialized manager's pollutant to a URL one", async () => {
		const { onsetpollutant } = await setup(
			{ [ANON_KEY]: { pollutant: "o3" } },
			{ initialized: true, startPollutant: "pm25", urlPollutant: true }
		);
		expect(onsetpollutant).not.toHaveBeenCalledWith("o3");
	});

	it("saves only what the person changes", async () => {
		const { screen, items, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_overlays")).toBeTruthy();
		trigger("mapsdk_options_overlays").click();
		await screen.getByRole("checkbox", { name: "Wind" }).click();
		expect(items.get(ANON_KEY)).toBe('{"v":1,"values":{"wind":true}}');

		trigger("PM2.5").click();
		await screen.getByRole("radio", { name: /Ozone/ }).click();
		expect(valuesAt(items, ANON_KEY)).toEqual({ wind: true, pollutant: "o3" });
	});

	it("clears the entry and puts the defaults back on Reset, without saving", async () => {
		const { screen, storage, items, onchanged, trigger } = await setup({
			[ANON_KEY]: { wind: true }
		});
		expect(mapOptions.wind).toBe(true);
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		storage.setItem.mockClear();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		expect(items.has(ANON_KEY)).toBe(false);
		expect(mapOptions.wind).toBe(false);
		expect(storage.setItem).not.toHaveBeenCalled();
		expect(onchanged).not.toHaveBeenCalled();
	});

	it("keeps a signed-in person's Reset: a fresh read gives nothing", async () => {
		setUser(USER_7);
		const { screen, storage, items, trigger } = await setup({
			[ANON_KEY]: { wind: true },
			[settingsKey(USER_7)]: { fireAndSmoke: false }
		});
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		expect(createSavedSettings(storage, currentUser).read()).toEqual({});
		expect(valuesAt(items, ANON_KEY)).toEqual({ wind: true });
		expect(mapOptions.fireAndSmoke).toBe(true);
	});

	it("puts a saved type key back on a Reset before the metadata", async () => {
		const { screen, trigger } = await setup(
			{ [ANON_KEY]: { "type:purpleair": false } },
			{ metaLoaded: false }
		);
		expect(mapOptions["type:purpleair"]).toBe(false);
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		await screen.rerender({ metaLoaded: true });
		await expect.poll(() => mapOptions["type:airnow"]).toBe(true);
		expect(mapOptions["type:purpleair"]).toBe(true);
	});

	it("drops saved keys the toolbar no longer offers once the metadata is in", async () => {
		const { items } = await setup({ [ANON_KEY]: { gone: true, wind: true } });
		await expect.poll(() => valuesAt(items, ANON_KEY)).toEqual({ wind: true });
		expect("gone" in mapOptions).toBe(false);
		expect(mapOptions.wind).toBe(true);
	});

	it("copies the anonymous entry on a first sign-in", async () => {
		setUser(USER_7);
		const { items } = await setup({ [ANON_KEY]: { wind: true } });
		expect(valuesAt(items, settingsKey(USER_7))).toEqual({ wind: true });
		expect(mapOptions.wind).toBe(true);
	});

	it("switches to the new person's settings while showing", async () => {
		const { items, storage } = await setup({
			[ANON_KEY]: { wind: true },
			[settingsKey(USER_8)]: { fireAndSmoke: false }
		});
		expect(mapOptions.wind).toBe(true);
		await expect.poll(() => storage.getItem.mock.calls.length).toBeGreaterThan(0);
		storage.setItem.mockClear();

		setUser(USER_8);
		await expect.poll(() => mapOptions.fireAndSmoke).toBe(false);
		expect(mapOptions.wind).toBe(false);
		expect(valuesAt(items, ANON_KEY)).toEqual({ wind: true });
		expect(storage.setItem.mock.calls.some(([key]) => key === ANON_KEY)).toBe(false);
	});

	it("doesn't set the default pollutant in between on a switch to a saved one", async () => {
		const { onsetpollutant, trigger } = await setup({
			[ANON_KEY]: { pollutant: "o3" },
			[settingsKey(USER_8)]: { pollutant: "none" }
		});
		await expect.poll(() => trigger("Ozone")).toBeTruthy();
		onsetpollutant.mockClear();

		setUser(USER_8);
		await expect.poll(() => monitorsDisplay.monitorsOn).toBe(false);
		expect(onsetpollutant).not.toHaveBeenCalled();
	});

	it("puts the default pollutant back on a switch to an entry without one", async () => {
		const { onsetpollutant, trigger } = await setup({
			[ANON_KEY]: { pollutant: "o3" },
			[settingsKey(USER_8)]: { wind: true }
		});
		await expect.poll(() => trigger("Ozone")).toBeTruthy();
		onsetpollutant.mockClear();

		setUser(USER_8);
		await expect.poll(() => mapOptions.wind).toBe(true);
		expect(onsetpollutant.mock.calls).toEqual([["pm25"]]);
	});
});

describe("the legend's saved state", () => {
	it("saves a click on the chevron, and opens folded after a reload", async () => {
		const first = await setup({}, { withLegend: true });
		await expect.element(first.legend()).toHaveAttribute("aria-expanded", "true");
		await first.legend().click();
		expect(valuesAt(first.items, ANON_KEY)).toEqual({ "legend:collapsed": true });
		const entry = valuesAt(first.items, ANON_KEY) as SavedValues;
		first.screen.unmount();

		// A reload.
		resetModuleState();
		const second = await setup({ [ANON_KEY]: entry }, { withLegend: true });
		await expect.element(second.legend()).toHaveAttribute("aria-expanded", "false");
		// The prune after the metadata keeps it.
		await expect.poll(() => second.storage.getItem.mock.calls.length).toBeGreaterThan(1);
		expect(valuesAt(second.items, ANON_KEY)).toEqual({ "legend:collapsed": true });
		await expect.element(second.legend()).toHaveAttribute("aria-expanded", "false");

		await second.legend().click();
		expect(valuesAt(second.items, ANON_KEY)).toEqual({ "legend:collapsed": false });
	});

	it("opens with nothing saved", async () => {
		const { legend } = await setup({ [ANON_KEY]: { wind: true } }, { withLegend: true });
		await expect.element(legend()).toHaveAttribute("aria-expanded", "true");
	});

	it("saves nothing for the narrow screen's automatic fold", async () => {
		await page.viewport(375, 667);
		const { screen, storage, legend } = await setup({}, { withLegend: true });
		await screen.rerender({ panelOpen: true });
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
		await screen.rerender({ panelOpen: false });
		await expect.element(legend()).toHaveAttribute("aria-expanded", "true");
		expect(storage.setItem).not.toHaveBeenCalled();
	});

	it("keeps the session's state on a remount, not the stored one", async () => {
		const first = await setup({}, { withLegend: true });
		await first.legend().click();
		first.screen.unmount();
		// Storage that disagrees (another tab, say): the remount doesn't apply it.
		const { storage, legend } = await setup(
			{ [ANON_KEY]: { "legend:collapsed": false } },
			{ withLegend: true }
		);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
		await expect.poll(() => storage.getItem.mock.calls.length).toBeGreaterThan(0);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
	});

	it("reopens the legend and clears its saved state on Reset", async () => {
		const { screen, items, legend, trigger } = await setup(
			{ [ANON_KEY]: { "legend:collapsed": true } },
			{ withLegend: true }
		);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		await expect.element(legend()).toHaveAttribute("aria-expanded", "true");
		expect(items.has(ANON_KEY)).toBe(false);
		expect("legend:collapsed" in mapOptions).toBe(false);
	});

	it("reopens on Reset a legend folded in this session", async () => {
		const { screen, items, legend, trigger } = await setup({}, { withLegend: true });
		await legend().click();
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		await expect.element(legend()).toHaveAttribute("aria-expanded", "true");
		expect(items.has(ANON_KEY)).toBe(false);
	});

	it("applies the new person's legend state on a switch", async () => {
		const { storage, legend } = await setup(
			{
				[ANON_KEY]: { "legend:collapsed": true },
				[settingsKey(USER_8)]: { wind: true },
				[settingsKey(USER_7)]: { "legend:collapsed": true }
			},
			{ withLegend: true }
		);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
		await expect.poll(() => storage.getItem.mock.calls.length).toBeGreaterThan(0);

		setUser(USER_8);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "true");
		setUser(USER_7);
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
	});

	it("never throws with blocked storage", async () => {
		const blocked = {
			getItem: () => {
				throw new Error("blocked");
			},
			setItem: () => {
				throw new Error("blocked");
			},
			removeItem: () => {
				throw new Error("blocked");
			}
		};
		const screen = await render(ToolbarHarness, {
			saved: createSavedSettings(blocked, currentUser),
			withLegend: true
		});
		const legend = screen.getByRole("button", { name: "Legend" });
		await expect.element(legend).toHaveAttribute("aria-expanded", "true");
		await legend.click();
		await expect.element(legend).toHaveAttribute("aria-expanded", "false");
	});
});

describe("without saved settings", () => {
	it("folds the legend and writes nothing", async () => {
		const getItem = vi.spyOn(Storage.prototype, "getItem");
		const setItem = vi.spyOn(Storage.prototype, "setItem");
		const { legend } = await setup({}, { withSaved: false, withLegend: true });
		await legend().click();
		await expect.element(legend()).toHaveAttribute("aria-expanded", "false");
		expect("legend:collapsed" in mapOptions).toBe(false);
		expect(getItem).not.toHaveBeenCalled();
		expect(setItem).not.toHaveBeenCalled();
	});

	it("touches no storage and keeps map-sdk's Reset", async () => {
		const getItem = vi.spyOn(Storage.prototype, "getItem");
		const setItem = vi.spyOn(Storage.prototype, "setItem");
		const { screen, onchanged, trigger } = await setup({}, { withSaved: false });
		await expect.poll(() => trigger("mapsdk_options_overlays")).toBeTruthy();
		trigger("mapsdk_options_overlays").click();
		await screen.getByRole("checkbox", { name: "Wind" }).click();
		trigger("mapsdk_options_settings").click();
		onchanged.mockClear();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		// map-sdk's own Reset row reaches the host as a change.
		expect(onchanged).toHaveBeenCalledTimes(1);
		expect(mapOptions.wind).toBe(false);
		expect(getItem).not.toHaveBeenCalled();
		expect(setItem).not.toHaveBeenCalled();
	});
});
