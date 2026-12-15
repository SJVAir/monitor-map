import { expect, it } from "vitest";
import type { DataSource, WeatherStationProperties } from "@sjvair/map-sdk/data";
import { mapWeatherStationsPlugin } from "../../src/lib/weather-stations/weather-stations-plugin.js";

const source = {
	status: { state: "ready" },
	scale: null,
	features: { type: "FeatureCollection", features: [] }
} as unknown as DataSource<WeatherStationProperties>;

it("is the weather-stations layer, unselectable, with a tooltip on tap", () => {
	const plugin = mapWeatherStationsPlugin(source);
	expect(plugin.id).toBe("weather-stations");
	expect(plugin.selectable).toBe(false);
	expect(plugin.tooltipOnTouch).not.toBe(false);
});
