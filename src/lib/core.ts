/**
 * Light entry (`@sjvair/monitor-map/core`): what a host app needs at startup, without the map.
 *
 * Nothing imported here may reach @maptiler/sdk, maplibre, @maptiler/weather or uplot at runtime;
 * `npm run test:bundle` enforces it. Everything is re-exported from the same modules the
 * main entry uses, so `monitorsManager` and the router context stay single instances
 * whichever entries a host mixes.
 */
export { configureMonitorMap, monitorMapConfig, type MonitorMapConfig } from "./config.svelte.js";
export {
	ROUTER_KEY,
	provideMonitorMapRouter,
	useMonitorMapRouter,
	type MonitorMapRouterApi
} from "./router-context";
export { monitorsManager } from "./monitors/monitors.svelte.js";
export { monitorMapUserChanged } from "./user.svelte.js";
export type { MonitorsManager, MonitorsInitOptions } from "./monitors/monitors.svelte.js";
export type { SettingsStorage } from "./settings/storage";
