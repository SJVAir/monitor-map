import { flushSync } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import type { MapContext } from "@sjvair/map-sdk";
import type { MapPopups } from "$lib/map/map-popup.svelte.js";

// maplibre's Popup needs a WebGL map: a stand-in records the options each popup is built with, and
// puts its element in the page while it is open.
const built: Record<string, unknown>[] = [];
vi.mock("@maptiler/sdk", () => ({
	Popup: class {
		#el = document.createElement("div");
		#onclose: (() => void)[] = [];
		constructor(options: Record<string, unknown>) {
			built.push(options);
			this.#el.dataset.popup = "";
		}
		setLngLat() {
			return this;
		}
		setDOMContent(node: Node) {
			this.#el.append(node);
			return this;
		}
		once(_event: string, listener: () => void) {
			this.#onclose.push(listener);
			return this;
		}
		addTo() {
			document.body.append(this.#el);
			return this;
		}
		remove() {
			this.#el.remove();
			for (const listener of this.#onclose.splice(0)) listener();
			return this;
		}
		getElement() {
			return this.#el;
		}
	}
}));

const container = document.createElement("div");
const gl = {
	getContainer: () => container,
	project: () => ({ x: 100, y: 100 }),
	unproject: () => ({ lng: 0, lat: 0 })
};
vi.mock("@sjvair/map-sdk", () => ({ maptilerMap: () => gl }));

const { mapPopups } = await import("$lib/map/map-popup.svelte.js");
const { default: EvPopup } = await import("$lib/ev-stations/EvPopup.svelte");
const { mount, onDestroy } = await import("svelte");

let plugins: { id: string }[] = $state.raw([]);
let basemap = $state("streets");
const map = {
	basemap: {
		get current() {
			return basemap;
		}
	},
	gl,
	get plugins() {
		return plugins;
	},
	easeTo: vi.fn()
} as unknown as MapContext;

/** The `refKey` of each content that was unmounted. */
const unmounted: string[] = [];

let cleanup: (() => void) | null = null;
afterEach(() => {
	cleanup?.();
	built.length = 0;
	unmounted.length = 0;
});

function popups(): MapPopups {
	let result!: MapPopups;
	plugins = [{ id: "ev-l2" }, { id: "methane-plumes" }, { id: "wind" }];
	cleanup = $effect.root(() => {
		result = mapPopups(map);
	});
	flushSync();
	return result;
}

/** Opens a popup that says `refKey`. */
function open(target: MapPopups, pluginId: string, refKey: string, touch = false) {
	target.open({
		pluginId,
		refKey,
		lngLat: [-119.8, 36.7],
		touch,
		mount: (element, onclose) =>
			mount(
				(...args: Parameters<typeof EvPopup>) => {
					onDestroy(() => unmounted.push(refKey));
					return EvPopup(...args);
				},
				{
					target: element,
					props: { station: { station_name: refKey } as never, onclose }
				}
			)
	});
	flushSync();
}

const shown = () => [...document.querySelectorAll("[data-popup]")].map((el) => el.textContent);

it("closes a popup a tap opened on a tap elsewhere", () => {
	open(popups(), "ev-l2", "a", true);
	expect(built.at(-1)?.closeOnClick).toBe(true);
});

it("keeps a popup a click opened open on a click elsewhere", () => {
	open(popups(), "ev-l2", "a");
	expect(built.at(-1)?.closeOnClick).toBe(false);
});

it("says which feature its popup shows", () => {
	const target = popups();
	expect(target.shows("ev-l2", "a")).toBe(false);
	open(target, "ev-l2", "a");
	expect(target.shows("ev-l2", "a")).toBe(true);
	expect(target.shows("ev-l3", "a")).toBe(false);
	expect(target.shows("ev-l2", "b")).toBe(false);
	target.close();
	expect(target.shows("ev-l2", "a")).toBe(false);
});

it("replaces another layer's popup", () => {
	const target = popups();
	open(target, "ev-l2", "a");
	open(target, "methane-plumes", "p");
	expect(shown()).toEqual([expect.stringContaining("p")]);
	expect(target.shows("ev-l2", "a")).toBe(false);
	expect(target.shows("methane-plumes", "p")).toBe(true);
	expect(unmounted).toEqual(["a"]);
});

it("closes from its Close button", () => {
	const target = popups();
	open(target, "ev-l2", "a");
	document.querySelector<HTMLButtonElement>("[data-popup] button")!.click();
	flushSync();
	expect(shown()).toEqual([]);
	expect(target.shows("ev-l2", "a")).toBe(false);
	expect(unmounted).toEqual(["a"]);
});

it("closes when its layer leaves the map, and only then", () => {
	const target = popups();
	open(target, "methane-plumes", "p");
	plugins = [{ id: "ev-l2" }, { id: "methane-plumes" }];
	flushSync();
	expect(shown()).toHaveLength(1);
	plugins = [{ id: "ev-l2" }];
	flushSync();
	expect(shown()).toEqual([]);
});

it("closes on a basemap switch", () => {
	open(popups(), "ev-l2", "a");
	basemap = "satellite";
	flushSync();
	expect(shown()).toEqual([]);
	expect(unmounted).toEqual(["a"]);
});

it("closes when the map's layout goes away", () => {
	open(popups(), "ev-l2", "a");
	cleanup!();
	expect(shown()).toEqual([]);
	expect(unmounted).toEqual(["a"]);
});
