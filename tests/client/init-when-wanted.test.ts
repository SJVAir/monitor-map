import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { initWhenWanted } from "$lib/weather-stations/init-when-wanted.svelte.js";
import { inEffectRoot } from "./fake-map.svelte.js";

let stop: (() => void) | undefined;

function start(init: () => Promise<void>, isOn: () => boolean) {
	stop = inEffectRoot(() => initWhenWanted({ init }, isOn));
	flushSync();
}

describe("initWhenWanted", () => {
	afterEach(() => {
		stop?.();
		stop = undefined;
		vi.restoreAllMocks();
	});

	it("does nothing while the layer is off", () => {
		const init = vi.fn(async () => {});
		start(init, () => false);
		expect(init).not.toHaveBeenCalled();
	});

	it("inits the first time the layer is turned on", () => {
		const init = vi.fn(async () => {});
		const on = new SvelteSet<true>();
		start(init, () => on.has(true));
		on.add(true);
		flushSync();
		expect(init).toHaveBeenCalledTimes(1);
	});

	it("inits once across on, off, on", () => {
		const init = vi.fn(async () => {});
		const on = new SvelteSet<true>([true]);
		start(init, () => on.has(true));
		on.delete(true);
		flushSync();
		on.add(true);
		flushSync();
		expect(init).toHaveBeenCalledTimes(1);
	});

	it("logs a failed init and doesn't throw", async () => {
		const error = new Error("down");
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		start(
			async () => {
				throw error;
			},
			() => true
		);
		await new Promise((r) => setTimeout(r, 0));
		expect(spy).toHaveBeenCalledWith(expect.anything(), error);
	});
});
