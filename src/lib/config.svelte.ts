import type { SettingsStorage } from "./settings/storage";

export interface MonitorMapConfig {
	maptilerKey: string;
	nrelKey: string;
	/** Saves what the person sets on the map. `true` uses localStorage; or pass your own `storage`. */
	savedSettings?: boolean | { storage?: SettingsStorage };
}

let current: MonitorMapConfig | null = null;

/** Hosts call this once at startup, before the map or the EV layer is used. */
export function configureMonitorMap(config: MonitorMapConfig): void {
	current = { ...config };
}

export function monitorMapConfig(): MonitorMapConfig {
	if (!current) throw new Error("monitor-map: call configureMonitorMap() first");
	return current;
}
