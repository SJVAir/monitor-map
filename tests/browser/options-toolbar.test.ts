import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "vitest/browser";
import type { OptionValues } from "@sjvair/map-sdk";
import "../../src/app.css";
import { mapOptions, monitorsDisplay } from "$lib/options/option-values.svelte.js";
import ToolbarHarness from "./ToolbarHarness.svelte";
import { parkPointer } from "./park-pointer";

beforeEach(async () => {
	for (const key of Object.keys(mapOptions)) delete mapOptions[key];
	monitorsDisplay.monitorsOn = true;
	await page.viewport(1280, 800);
	await parkPointer();
});

async function setup() {
	const onchanged = vi.fn<(next: OptionValues, changed: string[]) => void>();
	const onreading = vi.fn<(reading: string) => void>();
	const screen = await render(ToolbarHarness, { onchanged, onreading });
	const triggers = () =>
		Array.from(screen.container.querySelectorAll<HTMLButtonElement>(".mapsdk-options-trigger"));
	const trigger = (label: string) => {
		const found = triggers().find((b) => b.textContent?.trim() === label);
		if (!found) throw new Error(`no trigger "${label}"`);
		return found;
	};
	return { screen, onchanged, onreading, triggers, trigger };
}

describe("monitor-map's options toolbar", () => {
	it("shows the triggers in order", async () => {
		const { triggers } = await setup();
		await expect
			.poll(() => triggers().map((b) => b.textContent?.trim()))
			.toEqual([
				"PM2.5",
				"mapsdk_options_monitors",
				"mapsdk_options_layers",
				"mapsdk_options_overlays",
				"mapsdk_options_settings"
			]);
	});

	it("turns monitors off and disables Monitors when None is picked", async () => {
		const { screen, trigger } = await setup();
		await expect.poll(() => trigger("PM2.5")).toBeTruthy();
		trigger("PM2.5").click();
		await screen.getByRole("radio", { name: "mapsdk_options_none" }).click();
		expect(monitorsDisplay.monitorsOn).toBe(false);
		await expect.poll(() => trigger("mapsdk_options_monitors").disabled).toBe(true);
	});

	it("flips a whole monitor group in one change", async () => {
		const { screen, onchanged, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_monitors")).toBeTruthy();
		trigger("mapsdk_options_monitors").click();
		const heading = screen.getByRole("checkbox", { name: "Reference-grade" });
		await expect.element(heading).toBeChecked();
		onchanged.mockClear();
		await heading.click();
		expect(onchanged).toHaveBeenCalledTimes(1);
		expect(onchanged.mock.calls[0][1]).toEqual(["type:airnow"]);
		expect(mapOptions["type:airnow"]).toBe(false);
		expect(mapOptions["type:purpleair"]).toBe(true);
	});

	it("opens and closes the EV levels like the Monitors groups", async () => {
		const { screen, onchanged, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		const ev = screen.getByRole("checkbox", { name: "EV Chargers" });
		await expect.element(ev).not.toBeChecked();
		const toggle = () =>
			ev.element().closest(".mapsdk-option-group")!.querySelector<HTMLButtonElement>("button")!;
		// Off by default, so the list starts closed; its button opens it without turning anything on.
		expect(toggle().getAttribute("aria-expanded")).toBe("false");
		await expect.element(screen.getByRole("checkbox", { name: "Level 2" })).not.toBeInTheDocument();
		toggle().click();
		await expect.element(screen.getByRole("checkbox", { name: "Level 2" })).not.toBeChecked();
		await expect.element(screen.getByRole("checkbox", { name: "Level 3" })).not.toBeChecked();
		expect(onchanged).not.toHaveBeenCalled();
		// The heading turns both levels on in one change; turning it off leaves the list open.
		await ev.click();
		expect(onchanged).toHaveBeenCalledTimes(1);
		expect(mapOptions["ev:lvl2"]).toBe(true);
		expect(mapOptions["ev:lvl3"]).toBe(true);
		await ev.click();
		expect(mapOptions["ev:lvl2"]).toBe(false);
		expect(mapOptions["ev:lvl3"]).toBe(false);
		await expect.element(screen.getByRole("checkbox", { name: "Level 2" })).toBeVisible();
	});

	it("offers a Marker Clusters switch per layer in Settings", async () => {
		const { screen, onchanged, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_settings")).toBeTruthy();
		trigger("mapsdk_options_settings").click();
		const clusters = screen.getByRole("checkbox", { name: "mapsdk_options_marker_clusters" });
		await expect.element(clusters).toBeChecked();
		const group = clusters.element().closest(".mapsdk-option-group")!;
		const list = () => group.nextElementSibling as HTMLElement;
		await expect.poll(() => list()?.matches(".mapsdk-option-children")).toBe(true);
		const names = Array.from(list().querySelectorAll<HTMLInputElement>("input[type=checkbox]")).map(
			(input) => [input.closest("label")?.textContent?.trim(), input.checked]
		);
		expect(names).toEqual([
			["mapsdk_options_clusters_monitors", true],
			["mapsdk_options_clusters_spray_notices", true],
			["EV Chargers", true]
		]);
		onchanged.mockClear();
		list().querySelectorAll<HTMLInputElement>("input[type=checkbox]")[2].click();
		await expect.poll(() => onchanged.mock.calls.length).toBe(1);
		expect(onchanged.mock.calls[0][1]).toEqual(["clustered:ev"]);
		expect(mapOptions["clustered:ev"]).toBe(false);
		expect(mapOptions["clustered:monitors"]).toBe(true);
	});

	it("puts Weather Stations before EV Chargers, its readings only while it's on", async () => {
		const { screen, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		const row = screen.getByRole("checkbox", { name: "mapsdk_options_weather_stations" });
		await expect.element(row).toBeVisible();
		const names = () =>
			screen
				.getByRole("checkbox")
				.elements()
				.map((e) => e.getAttribute("aria-label") ?? e.closest("label")?.textContent?.trim());
		const order = names();
		expect(order.indexOf("EV Chargers")).toBe(order.length - 1);
		expect(order.indexOf("mapsdk_options_weather_stations")).toBe(order.length - 2);
		await expect
			.element(screen.getByRole("radio", { name: "mapsdk_weather_reading_temperature" }))
			.not.toBeInTheDocument();

		await row.click();
		const readings = ["temperature", "humidity", "dewpoint", "wind", "precipitation"];
		for (const r of readings) {
			await expect
				.element(screen.getByRole("radio", { name: `mapsdk_weather_reading_${r}` }))
				.toBeVisible();
		}
		const radios = screen
			.getByRole("radio")
			.elements()
			.map((e) => e.getAttribute("aria-label") ?? e.closest("label")?.textContent?.trim())
			.filter((n) => n?.startsWith("mapsdk_weather_reading_"));
		expect(radios).toEqual(readings.map((r) => `mapsdk_weather_reading_${r}`));
		await expect
			.element(screen.getByRole("radio", { name: "mapsdk_weather_reading_temperature" }))
			.toBeChecked();
	});

	it("puts Methane Plumes, then Pesticide Sprays, under Fire & Smoke, off until toggled", async () => {
		const { screen, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		const row = screen.getByRole("checkbox", { name: "mapsdk_spray_notices_row" });
		await expect.element(row).toBeVisible();
		await expect.element(row).not.toBeChecked();
		const methane = screen.getByRole("checkbox", { name: "mapsdk_methane_row" });
		await expect.element(methane).not.toBeChecked();
		const order = screen
			.getByRole("checkbox")
			.elements()
			.map((e) => e.getAttribute("aria-label") ?? e.closest("label")?.textContent?.trim());
		const at = (n: string) => order.indexOf(n);
		expect(at("mapsdk_methane_row")).toBe(at("mapsdk_options_fire_smoke") + 1);
		expect(at("mapsdk_spray_notices_row")).toBe(at("mapsdk_methane_row") + 1);
		expect(at("mapsdk_options_weather_stations")).toBe(at("mapsdk_spray_notices_row") + 1);
		await row.click();
		expect(mapOptions.sprayNotices).toBe(true);
		await methane.click();
		expect(mapOptions.methanePlumes).toBe(true);
	});

	it("passes a picked reading to the weather store", async () => {
		const { screen, onreading, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_layers")).toBeTruthy();
		trigger("mapsdk_options_layers").click();
		await screen.getByRole("checkbox", { name: "mapsdk_options_weather_stations" }).click();
		await screen.getByRole("radio", { name: "mapsdk_weather_reading_humidity" }).click();
		expect(mapOptions["weatherStations:reading"]).toBe("humidity");
		expect(onreading).toHaveBeenCalledWith("humidity");
	});

	it("puts the defaults back in one change on Reset", async () => {
		const { screen, onchanged, onreading, trigger } = await setup();
		await expect.poll(() => trigger("mapsdk_options_overlays")).toBeTruthy();
		trigger("mapsdk_options_overlays").click();
		await screen.getByRole("checkbox", { name: "Wind" }).click();
		trigger("mapsdk_options_monitors").click();
		await screen.getByRole("checkbox", { name: "PurpleAir" }).click();
		trigger("mapsdk_options_layers").click();
		await screen.getByRole("checkbox", { name: "mapsdk_spray_notices_row" }).click();
		await screen.getByRole("checkbox", { name: "mapsdk_options_weather_stations" }).click();
		await screen.getByRole("radio", { name: "mapsdk_weather_reading_humidity" }).click();
		expect(mapOptions.sprayNotices).toBe(true);
		expect(mapOptions.weatherStations).toBe(true);
		expect(mapOptions["weatherStations:reading"]).toBe("humidity");
		expect(mapOptions.wind).toBe(true);
		expect(mapOptions["type:purpleair"]).toBe(false);

		trigger("mapsdk_options_settings").click();
		onchanged.mockClear();
		await screen.getByRole("button", { name: "mapsdk_options_reset" }).click();
		expect(onchanged).toHaveBeenCalledTimes(1);
		expect(mapOptions).toMatchObject({
			inactive: false,
			inside: false,
			collocationSites: false,
			"clustered:monitors": true,
			"clustered:sprayNotices": true,
			"clustered:ev": true,
			fireAndSmoke: true,
			"ev:lvl2": false,
			"ev:lvl3": false,
			wind: false,
			weatherStations: false,
			sprayNotices: false,
			"weatherStations:reading": "temperature"
		});
		expect(onreading).toHaveBeenLastCalledWith("temperature");
		expect(mapOptions["type:purpleair"]).toBe(true);
		expect(mapOptions["type:airnow"]).toBe(true);
	});
});
