/**
 * Whether `MapShell`'s escape hatch should load `anchor`'s page in full: a plain click on a link to
 * a page outside the map's own routes, which sv-router would otherwise try to show. Everything the
 * browser handles by itself is left to it, or the click would act twice: a link with a `target` (a
 * new tab) or a `download`, a click with a modifier key, and an address that isn't a page (`tel:`).
 */
export function escapesMap(
	anchor: HTMLAnchorElement,
	event: MouseEvent,
	routes: { rootPath: string; knownRoutes: string[] }
): boolean {
	if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
	if (!anchor.hasAttribute("href")) return false;
	if (anchor.hasAttribute("target") || anchor.hasAttribute("download")) return false;
	if (anchor.protocol !== "http:" && anchor.protocol !== "https:") return false;
	const { pathname } = anchor;
	return pathname !== routes.rootPath && !routes.knownRoutes.some((r) => pathname.startsWith(r));
}
