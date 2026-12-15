import { weatherStationsPlugin, type MapPlugin } from "@sjvair/map-sdk";
import type { DataSource, WeatherStationProperties } from "@sjvair/map-sdk/data";

/** The map's weather stations layer: reading arrows, never clustered, not selectable. */
export function mapWeatherStationsPlugin(source: DataSource<WeatherStationProperties>): MapPlugin {
	return weatherStationsPlugin({
		id: "weather-stations",
		source,
		layerLabel: "Weather stations"
	});
}
