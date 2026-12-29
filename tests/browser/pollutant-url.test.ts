import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { createRouter, Router, type Routes } from "sv-router";
import PollutantUrlMap from "./PollutantUrlMap.svelte";
import PollutantUrlPage from "./PollutantUrlPage.svelte";
import { fakeMap } from "./pollutant-url-map.svelte.js";
import { router } from "./pollutant-url-router";

// The real router and the browser's own history, as in the app: the map sits beside other pages.
let releaseSlowPage: () => void = () => {};
const slowPage = vi.hoisted(() => ({ load: () => Promise.resolve<unknown>(null) }));
vi.mock("./PollutantUrlSlowPage.svelte", () => slowPage.load());

const map: Routes = {
	layout: PollutantUrlMap,
	"/": PollutantUrlPage,
	"/monitor/:id": PollutantUrlPage
};
const testUrl = location.href;
let screen: Awaited<ReturnType<typeof render>> | undefined;

const address = () => location.pathname + location.search;
const shown = () => (fakeMap.monitorsOn ? fakeMap.pollutant : "none");

/** The address and the map's pollutant, once they have settled on these. */
async function settlesOn(url: string, pollutant?: string) {
	await vi.waitFor(() => {
		expect(address()).toBe(url);
		if (pollutant) expect(shown()).toBe(pollutant);
	});
	// An effect that undoes the step would run by now.
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(address()).toBe(url);
	if (pollutant) expect(shown()).toBe(pollutant);
}

async function open(url: string) {
	history.pushState(null, "", url);
	screen = await render(Router);
}

beforeEach(() => {
	fakeMap.reset();
	router.current = createRouter({
		"/my-air": PollutantUrlPage,
		"/slow": () => import("./PollutantUrlSlowPage.svelte"),
		"/monitor-map": map
	} as Routes) as typeof router.current;
});

afterEach(async () => {
	releaseSlowPage();
	await screen?.unmount();
	history.pushState(null, "", testUrl);
});

async function openMapFromMyAir(search = "") {
	await open("/my-air");
	await settlesOn("/my-air");
	await router.current!.navigate(`/monitor-map/`, { search } as never);
	fakeMap.loaded("pm25");
	await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
}

describe("syncPollutantUrl with the real router", () => {
	it("lets Back leave the map", async () => {
		await openMapFromMyAir();
		history.back();
		await settlesOn("/my-air");
	});

	it("replaces an unknown pollutant, so Back leaves the map", async () => {
		await openMapFromMyAir("pollutant=xyz");
		history.back();
		await settlesOn("/my-air");
	});

	it("lets Back close a monitor, then leave the map", async () => {
		await openMapFromMyAir();
		await router.current!.navigate("/monitor-map/monitor/:id", { params: { id: "a" } } as never);
		await settlesOn("/monitor-map/monitor/a?pollutant=pm25");
		history.back();
		await settlesOn("/monitor-map/?pollutant=pm25");
		history.back();
		await settlesOn("/my-air");
	});

	it.each(["/monitor-map/", "/monitor-map/?pollutant=pm25"])(
		"goes back and forward through changes of pollutant, opened at %s",
		async (url) => {
			await open(url);
			fakeMap.loaded("pm25");
			await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
			fakeMap.setPollutant("o3");
			await settlesOn("/monitor-map/?pollutant=o3", "o3");
			history.back();
			await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
			history.forward();
			await settlesOn("/monitor-map/?pollutant=o3", "o3");
			fakeMap.monitorsOn = false;
			await settlesOn("/monitor-map/?pollutant=none", "none");
			history.back();
			await settlesOn("/monitor-map/?pollutant=o3", "o3");
			history.back();
			await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
		}
	);

	it("applies the address's pollutant to a map that is already loaded", async () => {
		fakeMap.loaded("pm25");
		await open("/monitor-map/?pollutant=o3");
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
	});

	it("leaves the address of a page that is still loading alone", async () => {
		const gate = new Promise<void>((resolve) => (releaseSlowPage = resolve));
		slowPage.load = async () => {
			await gate;
			return { default: PollutantUrlPage };
		};
		await open("/monitor-map/");
		history.replaceState(null, "", "/slow");
		await router.current!.navigate("/monitor-map/");
		fakeMap.loaded("pm25");
		await settlesOn("/monitor-map/?pollutant=pm25", "pm25");

		history.back();
		await settlesOn("/slow");
		fakeMap.setPollutant("o3");
		await settlesOn("/slow");
		releaseSlowPage();
		await settlesOn("/slow");
	});

	it("reports Back and Forward that change the pollutant, None included", async () => {
		await openMapFromMyAir();
		fakeMap.setPollutant("o3");
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		fakeMap.monitorsOn = false;
		await settlesOn("/monitor-map/?pollutant=none", "none");
		expect(fakeMap.steps).toEqual([]);
		history.back();
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		history.forward();
		await settlesOn("/monitor-map/?pollutant=none", "none");
		history.go(-2);
		await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
		expect(fakeMap.steps).toEqual(["o3", "none", "pm25"]);
		history.back();
		await settlesOn("/my-air");
		expect(fakeMap.steps).toEqual(["o3", "none", "pm25"]);
	});

	it("reports nothing for a link, nor for Back when the pollutant stays", async () => {
		await openMapFromMyAir();
		// A link to another pollutant, followed with the map open.
		await router.current!.navigate("/monitor-map/", { search: "pollutant=o3" } as never);
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		await router.current!.navigate("/monitor-map/monitor/:id", {
			params: { id: "a" },
			search: "pollutant=o3"
		} as never);
		await settlesOn("/monitor-map/monitor/a?pollutant=o3", "o3");
		history.back();
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		// Another link, right after a Back that changed nothing.
		await router.current!.navigate("/monitor-map/", { search: "pollutant=pm25" } as never);
		await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
		expect(fakeMap.steps).toEqual([]);
	});

	it("reports nothing for a link followed before Back's page has loaded", async () => {
		const gate = new Promise<void>((resolve) => (releaseSlowPage = resolve));
		slowPage.load = async () => {
			await gate;
			return { default: PollutantUrlPage };
		};
		await open("/monitor-map/");
		history.replaceState(null, "", "/slow?pollutant=o3");
		await router.current!.navigate("/monitor-map/");
		fakeMap.loaded("pm25");
		await settlesOn("/monitor-map/?pollutant=pm25", "pm25");
		history.back();
		await settlesOn("/slow?pollutant=o3", "pm25");
		await router.current!.navigate("/monitor-map/", { search: "pollutant=o3" } as never);
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		expect(fakeMap.steps).toEqual([]);
	});

	it("reports nothing when Back opens the map again from another page", async () => {
		await openMapFromMyAir();
		fakeMap.setPollutant("o3");
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		await router.current!.navigate("/my-air");
		await settlesOn("/my-air");
		fakeMap.setPollutant("pm25");
		history.back();
		await settlesOn("/monitor-map/?pollutant=o3", "o3");
		expect(fakeMap.steps).toEqual([]);
	});
});
