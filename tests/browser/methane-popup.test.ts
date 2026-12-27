import { expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import type { MethaneMeta } from "@sjvair/sdk";
import type { MethanePlumeProperties } from "@sjvair/map-sdk/data";
import en from "@sjvair/map-sdk/messages/en.json";
import "../../src/app.css";
import MethanePopup from "$lib/methane-plumes/MethanePopup.svelte";

const table: Record<string, string> = en;
const messages = (key: string, params: Record<string, unknown> = {}) =>
	(table[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ""));

const source = {
	refKey: "p",
	sector: "Waste, water and recycling with a long name that wraps",
	county: "Kern County",
	group: "waste",
	rate_text: "120 kg/hr",
	det: 3,
	obs: 9,
	lng: -119.5,
	lat: 35.4,
	plume: { date: "2026-09-13", rate_text: "300 kg/hr", image_url: null }
} as unknown as MethanePlumeProperties;

const meta = {
	groups: [],
	attribution: { text: "Data by Carbon Mapper", url: "https://carbonmapper.org" },
	links: { source_area: "https://www.sjvair.com/tools/emissions/near/methane/?radius=1" },
	link_params: {
		source_area: [
			{ param: "lat", from: "lat" },
			{ param: "lng", from: "lng" }
		]
	}
} as unknown as MethaneMeta;

function props(overrides: { meta?: MethaneMeta | null; onclose?: () => void } = {}) {
	return {
		source,
		meta: null,
		messages: messages as never,
		format: { number: (n: number) => String(n) } as never,
		onclose: () => {},
		...overrides
	};
}

it("links to the source's area in the explorer once the metadata arrives", async () => {
	const screen = await render(MethanePopup, props());
	await expect.element(screen.getByText("Kern County")).toBeVisible();
	const link = screen.getByRole("link", { name: messages("mapsdk_methane_link") });
	expect(link.query()).toBeNull();

	await screen.rerender(props({ meta }));
	await expect.element(link).toHaveAttribute("target", "_blank");
	const url = new URL((link.element() as HTMLAnchorElement).href);
	expect(url.origin + url.pathname).toBe("https://www.sjvair.com/tools/emissions/near/methane/");
	expect(url.searchParams.get("lat")).toBe("35.4");
	expect(url.searchParams.get("lng")).toBe("-119.5");
});

it("has a Close button clear of the title", async () => {
	const onclose = vi.fn();
	const screen = await render(MethanePopup, props({ onclose }));
	const button = screen.getByRole("button", { name: "Close" });
	await expect.element(button).toBeVisible();

	const b = button.element().getBoundingClientRect();
	const range = document.createRange();
	range.selectNodeContents(screen.container.querySelector(".mapsdk-methane-title")!);
	const lines = [...range.getClientRects()];
	expect(lines.length).toBeGreaterThan(1);
	for (const line of lines) {
		expect(line.right <= b.left || line.top >= b.bottom).toBe(true);
	}

	await button.click();
	expect(onclose).toHaveBeenCalledOnce();
});
