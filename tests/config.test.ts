import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("monitor-map config", () => {
	beforeEach(() => vi.resetModules());

	it("throws before configureMonitorMap", async () => {
		const { monitorMapConfig } = await import("$lib/config.svelte");
		expect(() => monitorMapConfig()).toThrow("call configureMonitorMap() first");
	});

	it("returns what was configured", async () => {
		const m = await import("$lib/config.svelte");
		m.configureMonitorMap({ maptilerKey: "a", nrelKey: "b" });
		expect(m.monitorMapConfig()).toEqual({ maptilerKey: "a", nrelKey: "b" });
	});

	it("keeps the savedSettings option", async () => {
		const m = await import("$lib/config.svelte");
		m.configureMonitorMap({ maptilerKey: "a", nrelKey: "b", savedSettings: true });
		expect(m.monitorMapConfig().savedSettings).toBe(true);
	});
});

describe("savedSettings()", () => {
	beforeEach(() => vi.resetModules());
	afterEach(() => vi.unstubAllGlobals());

	it("is null before configureMonitorMap and without the option", async () => {
		const { savedSettings } = await import("$lib/settings/saved-settings.svelte");
		const { configureMonitorMap } = await import("$lib/config.svelte");
		expect(savedSettings()).toBeNull();
		configureMonitorMap({ maptilerKey: "a", nrelKey: "b" });
		expect(savedSettings()).toBeNull();
	});

	it("is a store with the option, made once per configure call", async () => {
		const data = new Map<string, string>();
		vi.stubGlobal("localStorage", {
			getItem: (k: string) => data.get(k) ?? null,
			setItem: (k: string, v: string) => void data.set(k, v),
			removeItem: (k: string) => void data.delete(k)
		});
		const { savedSettings } = await import("$lib/settings/saved-settings.svelte");
		const { configureMonitorMap } = await import("$lib/config.svelte");
		configureMonitorMap({ maptilerKey: "a", nrelKey: "b", savedSettings: true });
		const first = savedSettings();
		expect(first).not.toBeNull();
		expect(savedSettings()).toBe(first);
		first!.save({ wind: true });
		expect(data.get("sjvair-map:settings:anon")).toBeDefined();
		configureMonitorMap({ maptilerKey: "a", nrelKey: "b", savedSettings: true });
		expect(savedSettings()).not.toBe(first);
	});
});
