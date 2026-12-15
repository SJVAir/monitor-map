import type { OptionValues } from "@sjvair/map-sdk";
import { WEATHER_READINGS, type WeatherReading } from "@sjvair/map-sdk/stores";
import {
	applyPollutantSelection,
	currentSelection,
	parsePollutantParam,
	type PollutantTargets
} from "./pollutant-param";

/** The toolbar's values minus `pollutant` (the monitors manager owns that one). */
export const mapOptions: OptionValues = $state({});

/** Whether the monitors plugin is on; pollutant "none" turns it off. */
export const monitorsDisplay: { monitorsOn: boolean } = $state({ monitorsOn: true });

/** A monitor type is on unless its value is explicitly false. */
export function typeOn(values: OptionValues, type: string): boolean {
	return values["type:" + type] !== false;
}

/**
 * Fills keys missing from `mapOptions`; never overwrites, so values survive a remount. Skips
 * `pollutant`, which the monitors manager owns.
 */
export function initMapOptions(defaults: OptionValues): void {
	for (const [key, value] of Object.entries(defaults)) {
		if (key !== "pollutant" && !(key in mapOptions)) mapOptions[key] = value;
	}
}

export function toolbarValues(
	pollutant: string | null,
	monitorsOn: boolean,
	fallbackPollutant: string
): OptionValues {
	return {
		...mapOptions,
		pollutant: currentSelection(pollutant, monitorsOn) ?? fallbackPollutant
	};
}

export function applyOptionChange(
	next: OptionValues,
	changed: string[],
	targets: {
		manager: PollutantTargets["manager"];
		basemap: { select(id: string): void };
		weather: { setReading(reading: WeatherReading): void };
	}
): void {
	for (const key of changed) {
		if (key === "pollutant") {
			const selection = parsePollutantParam(next.pollutant);
			if (selection) {
				applyPollutantSelection(selection, {
					manager: targets.manager,
					options: monitorsDisplay
				});
			}
			continue;
		}
		mapOptions[key] = next[key];
		if (key === "basemap" && typeof next.basemap === "string") {
			targets.basemap.select(next.basemap);
		}
		// Reaches the store even while the layer is off, so turning it on shows the picked reading.
		if (key === "weatherStations:reading" && isWeatherReading(next[key])) {
			targets.weather.setReading(next[key]);
		}
	}
}

function isWeatherReading(value: unknown): value is WeatherReading {
	return (WEATHER_READINGS as readonly unknown[]).includes(value);
}

interface BoundBasemap {
	defaultId: string;
	onFallback(handler: (id: string) => void): () => void;
}

/**
 * Binds `mapOptions.basemap` to a newly mounted map's basemap. Without `keep`, the map opens on the
 * default basemap. With `keep` (saving on), it shows the basemap already in `mapOptions` and the
 * value becomes the id the map resolved it to. Follows fallbacks; returns the unsubscribe.
 */
export function bindBasemap(basemap: BoundBasemap, keep?: false): () => void;
export function bindBasemap(
	basemap: BoundBasemap & { current: string; select(id: string): void },
	keep: boolean
): () => void;
export function bindBasemap(
	basemap: BoundBasemap & { current?: string; select?(id: string): void },
	keep = false
): () => void {
	if (keep && basemap.select && basemap.current !== undefined) {
		// A fallback during this select is reported before onFallback is subscribed below; reading
		// `current` right after covers it.
		if (typeof mapOptions.basemap === "string") basemap.select(mapOptions.basemap);
		mapOptions.basemap = basemap.current;
	} else {
		mapOptions.basemap = basemap.defaultId;
	}
	return basemap.onFallback((id) => {
		mapOptions.basemap = id;
	});
}
