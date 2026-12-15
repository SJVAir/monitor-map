import { weatherStationsPlugin, type MapPlugin } from "@sjvair/map-sdk";
import type { DataSource, WeatherStationProperties } from "@sjvair/map-sdk/data";

/**
 * The map's weather stations layer: wraps map-sdk's weather stations preset (round labelled
 * markers, arrows for wind; a tooltip, no selection, no clusters).
 */
export function mapWeatherStationsPlugin(source: DataSource<WeatherStationProperties>): MapPlugin {
	return weatherStationsPlugin({
		id: "weather-stations",
		source,
		layerLabel: "Weather stations"
	});
}
