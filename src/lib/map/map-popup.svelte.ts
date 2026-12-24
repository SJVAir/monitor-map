import { unmount, untrack } from "svelte";
import { Popup } from "@maptiler/sdk";
import { maptilerMap, type MapContext } from "@sjvair/map-sdk";
import { popupAnchor, shiftInto, type Edges } from "./popup-placement";

/**
 * The popup's class. maplibre appends popups to the map container (MapView's `.mapsdk-gl`), which
 * the legend overlay follows; a z-index paints the popup above the legend (which has none) and
 * below map-sdk's list (2), card (3) and toolbar (4). `monitor-map-popup` gives it the theme's colors
 * (`PopupFrame.svelte`).
 */
export const MAP_POPUP_CLASS = "monitor-map-popup z-1";

/** The popup's gap from the map's edges and from the toolbar, in px. */
const MARGIN = 12;

/** The part of the map container a popup may cover: inside the margin, below the toolbar. */
function freeArea(container: HTMLElement): Edges {
	const toolbar =
		parseFloat(getComputedStyle(container).getPropertyValue("--mapsdk-toolbar-height")) || 0;
	return {
		top: toolbar + MARGIN,
		right: container.clientWidth - MARGIN,
		bottom: container.clientHeight - MARGIN,
		left: MARGIN
	};
}

export interface MapPopupRequest {
	/** The plugin the feature belongs to: the popup closes when it leaves the map. */
	pluginId: string;
	/** The feature the popup shows. */
	refKey: string;
	lngLat: [number, number];
	/**
	 * Whether a tap opened it. That one closes on a tap elsewhere; one a click opened stays open, so
	 * it can be read and used.
	 */
	touch: boolean;
	/** Mounts the content in `target`, in a `PopupFrame` whose Close button calls `onclose`. */
	mount(target: HTMLElement, onclose: () => void): Record<string, unknown>;
}

export interface MapPopups {
	/** Opens a popup, closing any other. */
	open(request: MapPopupRequest): void;
	close(): void;
	/**
	 * Whether the open popup is this feature's. Reactive: a layer leaves out that feature's hover
	 * card, which would cover the popup.
	 */
	shows(pluginId: string, refKey: string): boolean;
}

/**
 * The map's popup, for every layer that has one (a MapTiler `Popup` whose content has its own Close
 * button). One is open at a time; it closes on a basemap switch, when its plugin leaves the map, and
 * when the GL map is replaced. Call it during component setup: its effects live as long as the
 * component.
 */
export function mapPopups(map: MapContext): MapPopups {
	let current: { popup: Popup; pluginId: string; refKey: string } | null = $state.raw(null);

	function close() {
		const open = current;
		current = null;
		open?.popup.remove();
	}

	// A basemap switch or a new GL map closes it.
	$effect(() => {
		void map.basemap.current;
		void map.gl;
		untrack(close);
	});

	// So does its plugin leaving the map (its row turned off). A Marker Clusters flip removes and
	// re-adds the plugin in one pass, so the popup stays: the feature is still there.
	$effect(() => {
		const ids = map.plugins.map((plugin) => plugin.id);
		const open = current;
		if (open && !ids.includes(open.pluginId)) untrack(close);
	});

	$effect(() => () => untrack(close));

	return {
		open({ pluginId, refKey, lngLat, touch, mount }) {
			close();
			const gl = maptilerMap(map);
			if (!gl) return;
			const container = gl.getContainer();
			const area = freeArea(container);
			// Centred above or below the feature (never beside it, which a phone is too narrow for),
			// no wider than the map, then the map pans just enough to show all of it.
			const popup = new Popup({
				closeButton: false,
				closeOnClick: touch,
				// Focus moves below, once the popup is measured: maplibre's focus would scroll the map's
				// container (overflow: hidden) to a Close button out of view.
				focusAfterOpen: false,
				anchor: popupAnchor(gl.project(lngLat).y, area),
				maxWidth: `${area.right - area.left}px`,
				className: MAP_POPUP_CLASS
			});
			const target = document.createElement("div");
			const instance = mount(target, () => popup.remove());
			popup.setLngLat(lngLat).setDOMContent(target);
			// Once: a tap on another feature removes this popup, then maplibre's click closes it again.
			popup.once("close", () => {
				unmount(instance);
				if (current?.popup === popup) current = null;
			});
			current = { popup, pluginId, refKey };
			popup.addTo(gl);

			const box = popup.getElement().getBoundingClientRect();
			const origin = container.getBoundingClientRect();
			const [dx, dy] = shiftInto(
				{
					top: box.top - origin.top,
					right: box.right - origin.left,
					bottom: box.bottom - origin.top,
					left: box.left - origin.left
				},
				area
			);
			// Sub-pixel rounding is no reason to move the map.
			if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
				const center = gl.unproject([
					container.clientWidth / 2 - dx,
					container.clientHeight / 2 - dy
				]);
				map.easeTo({ center: [center.lng, center.lat] });
			}
			popup.getElement().querySelector("button")?.focus({ preventScroll: true });
		},
		close,
		shows: (pluginId, refKey) => current?.pluginId === pluginId && current.refKey === refKey
	};
}
