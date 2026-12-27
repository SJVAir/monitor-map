import type { OptionValues } from "@sjvair/map-sdk";

/** The toolbar's defaults (map-sdk's presets plus monitor-map's rows), as a spec fixture. */
export const OPTION_DEFAULTS: OptionValues = {
	inactive: false,
	inside: false,
	collocationSites: false,
	"clustered:monitors": true,
	"clustered:sprayNotices": true,
	"clustered:ev": true,
	fireAndSmoke: true,
	methanePlumes: false,
	sprayNotices: false,
	"ev:lvl2": false,
	"ev:lvl3": false,
	wind: false,
	weatherStations: false,
	"weatherStations:reading": "temperature"
};
