import { flushSync, unmount } from "svelte";
import { expect, it } from "vitest";
import type { MapContext } from "@sjvair/map-sdk";
import type { MethanePlumesStore } from "@sjvair/map-sdk/stores";
import type { MethaneMeta } from "@sjvair/sdk";
import type { MapPopupRequest, MapPopups } from "$lib/map/map-popup.svelte.js";
import { openMethanePopup } from "$lib/methane-plumes/open-methane-popup";

it("adds the explorer link to an open popup when the metadata arrives", () => {
	let meta = $state.raw<MethaneMeta | null>(null);
	const store = {
		get meta() {
			return meta;
		}
	} as MethanePlumesStore;
	const map = {
		messages: (key: string) => key,
		format: { number: String }
	} as unknown as MapContext;
	const requests: MapPopupRequest[] = [];
	const popups = {
		open: (request: MapPopupRequest) => void requests.push(request)
	} as unknown as MapPopups;
	const properties = {
		refKey: "p",
		det: 1,
		obs: 2,
		lat: 35.4,
		lng: -119.5,
		plume: { date: "2026-09-13" }
	};

	openMethanePopup(popups, map, store, { properties, lngLat: [-119.5, 35.4], touch: true });
	const [request] = requests;
	expect(request).toMatchObject({
		pluginId: "methane-plumes",
		refKey: "p",
		lngLat: [-119.5, 35.4],
		touch: true
	});

	const target = document.createElement("div");
	const content = request.mount(target, () => {});
	flushSync();
	expect(target.querySelector("a[target=_blank]")).toBeNull();

	meta = {
		groups: [],
		links: { source_area: "https://www.sjvair.com/tools/emissions/near/methane/" },
		link_params: { source_area: [{ param: "lat", from: "lat" }] }
	} as unknown as MethaneMeta;
	flushSync();
	const link = target.querySelector<HTMLAnchorElement>("a[target=_blank]");
	expect(link?.href).toBe("https://www.sjvair.com/tools/emissions/near/methane/?lat=35.4");
	void unmount(content);
});
