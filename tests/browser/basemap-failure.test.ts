import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "vitest/browser";
import type { MapContext } from "@sjvair/map-sdk";
import "../../src/app.css";
import { disable, enable } from "$lib/LoadScreen.svelte";
import BasemapFailureHarness from "./BasemapFailureHarness.svelte";
import { parkPointer } from "./park-pointer";

// A real map whose basemap can't be loaded, as when it is opened without a connection. The load
// screen shows only the first time a page opens the map, so later the map itself has to say so.

const STYLE_URL = "https://basemap.test/style.json";
const EMPTY_STYLE = { version: 8, sources: {}, layers: [] };
const MESSAGE = "Couldn't load the map.";
const SAYS_SO = `${MESSAGE} Try again`;

let offline = true;
let map: MapContext;

beforeEach(async () => {
	offline = true;
	const realFetch = window.fetch;
	vi.spyOn(window, "fetch").mockImplementation((input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		if (!url.startsWith(STYLE_URL)) return realFetch(input, init);
		return offline
			? Promise.reject(new TypeError("Failed to fetch"))
			: Promise.resolve(Response.json(EMPTY_STYLE));
	});
	await page.viewport(1280, 800);
	await parkPointer();
});

afterEach(() => {
	vi.restoreAllMocks();
	enable();
});

const open = () =>
	render(BasemapFailureHarness, { styleUrl: STYLE_URL, onmap: (made: MapContext) => (map = made) });

it("says so on the map once the load screen is gone, and Try again loads it", async () => {
	disable();
	const screen = await open();
	await expect.element(screen.getByRole("alert")).toHaveTextContent(SAYS_SO);

	// Still offline: the message comes back.
	await screen.getByRole("button", { name: "Try again" }).click();
	await expect.poll(() => map.basemap.failed).toBe(true);
	await expect.element(screen.getByRole("alert")).toHaveTextContent(SAYS_SO);

	offline = false;
	await screen.getByRole("button", { name: "Try again" }).click();
	await expect.element(screen.getByRole("alert")).not.toBeInTheDocument();
	await expect.poll(() => map.ready).toBe(true);
});

it("leaves the toolbar usable, with its menus above the message", async () => {
	// Narrow enough that the open menu reaches over the middle of the map.
	await page.viewport(800, 420);
	disable();
	const screen = await open();
	await expect.element(screen.getByRole("alert")).toBeVisible();
	const card = screen.getByRole("alert").element().getBoundingClientRect();
	await screen.getByRole("button", { name: "Layers" }).click();
	const menu = () =>
		[...screen.container.querySelectorAll<HTMLElement>(".mapsdk-options input")]
			.map((el) => el.closest("label") ?? el)
			.map((el) => el.getBoundingClientRect())
			.find(
				(r) => r.width > 0 && r.bottom > card.top && r.right > card.left && r.left < card.right
			);
	await expect.poll(menu).toBeTruthy();
	const row = menu()!;
	const x = (Math.max(row.left, card.left) + Math.min(row.right, card.right)) / 2;
	const y = (Math.max(row.top, card.top) + Math.min(row.bottom, card.bottom)) / 2;
	const hit = document.elementFromPoint(x, y);
	expect(hit?.closest('[role="alert"]')).toBeNull();
});

it("leaves the message to the load screen while that is up", async () => {
	const screen = await open();
	await expect.element(screen.getByText("On the load screen")).toBeVisible();
	await expect.element(screen.getByText(MESSAGE)).not.toBeInTheDocument();
});
