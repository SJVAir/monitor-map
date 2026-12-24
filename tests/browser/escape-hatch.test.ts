import { expect, it } from "vitest";
import { escapesMap } from "$lib/map/escape-hatch";

// In the browser project: a real anchor resolves `href` against the page.

const routes = { rootPath: "/", knownRoutes: ["/monitor/"] };

function anchor(attributes: Record<string, string>): HTMLAnchorElement {
	const a = document.createElement("a");
	for (const [name, value] of Object.entries(attributes)) a.setAttribute(name, value);
	return a;
}

function click(init: MouseEventInit = {}) {
	return new MouseEvent("click", init);
}

it("loads a link to another page in full", () => {
	expect(escapesMap(anchor({ href: "/tools/emissions/" }), click(), routes)).toBe(true);
	expect(escapesMap(anchor({ href: "https://example.org/page" }), click(), routes)).toBe(true);
});

it("leaves the map's own routes to the router", () => {
	expect(escapesMap(anchor({ href: "/" }), click(), routes)).toBe(false);
	expect(escapesMap(anchor({ href: "/monitor/abc" }), click(), routes)).toBe(false);
});

it("leaves a link that opens in a new tab alone", () => {
	const explorer = anchor({ href: "/tools/emissions/", target: "_blank" });
	expect(escapesMap(explorer, click(), routes)).toBe(false);
	// The EV popup's address link, in a host whose map isn't at "/".
	const maps = anchor({ href: "https://maps.google.com/?q=x", target: "_blank" });
	expect(escapesMap(maps, click(), { ...routes, rootPath: "/monitor-map" })).toBe(false);
});

it("leaves a download alone", () => {
	expect(escapesMap(anchor({ href: "/file.csv", download: "" }), click(), routes)).toBe(false);
});

it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])("leaves a click with %s alone", (key) => {
	const link = anchor({ href: "/tools/emissions/" });
	expect(escapesMap(link, click({ [key]: true }), routes)).toBe(false);
});

it("leaves an address that isn't a page alone", () => {
	expect(escapesMap(anchor({ href: "tel:+15551234567" }), click(), routes)).toBe(false);
});

it("leaves an anchor without an address alone", () => {
	expect(escapesMap(anchor({}), click(), routes)).toBe(false);
});
