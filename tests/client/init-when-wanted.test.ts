import { afterEach, describe, expect, it, vi } from "vitest";
import { flushSync } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { initWhenWanted, pollWhenWanted } from "$lib/map/init-when-wanted.svelte.js";
import { inEffectRoot } from "./fake-map.svelte.js";

let stop: (() => void) | undefined;

function start(init: () => Promise<void>, isOn: () => boolean) {
	stop = inEffectRoot(() => initWhenWanted({ init }, isOn, "Pesticide sprays"));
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
		expect(spy).toHaveBeenCalledWith("Pesticide sprays failed to load:", error);
	});
});

describe("pollWhenWanted", () => {
	let stopPoll: (() => void) | undefined;
	afterEach(() => {
		stopPoll?.();
		stopPoll = undefined;
	});

	function startPoll(
		store: { resumeAutoUpdate(): void; pauseAutoUpdate(): void },
		isOn: () => boolean
	) {
		stopPoll = inEffectRoot(() => pollWhenWanted(store, isOn));
		flushSync();
	}

	it("pauses while the layer is off and resumes when it is turned on", () => {
		const store = { resumeAutoUpdate: vi.fn(), pauseAutoUpdate: vi.fn() };
		const on = new SvelteSet<true>();
		startPoll(store, () => on.has(true));
		expect(store.pauseAutoUpdate).toHaveBeenCalledTimes(1);
		expect(store.resumeAutoUpdate).not.toHaveBeenCalled();
		on.add(true);
		flushSync();
		expect(store.resumeAutoUpdate).toHaveBeenCalledTimes(1);
		on.delete(true);
		flushSync();
		expect(store.pauseAutoUpdate).toHaveBeenCalledTimes(2);
	});

	it("resumes at once when it starts with the layer on", () => {
		const store = { resumeAutoUpdate: vi.fn(), pauseAutoUpdate: vi.fn() };
		startPoll(store, () => true);
		expect(store.resumeAutoUpdate).toHaveBeenCalledTimes(1);
		expect(store.pauseAutoUpdate).not.toHaveBeenCalled();
	});
});
