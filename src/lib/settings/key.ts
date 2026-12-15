export const ANON_KEY = "sjvair-map:settings:anon";

/**
 * cyrb53 (seed 0) as 14 hex digits. It keeps the id from being readable in storage; it is not
 * secret.
 */
export function hashId(id: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < id.length; i++) {
		const ch = id.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 2654435761);
		h2 = Math.imul(h2 ^ ch, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

export function settingsKey(
	user: { is_authenticated?: unknown; id?: unknown } | undefined
): string {
	if (!user?.is_authenticated) return ANON_KEY;
	const { id } = user;
	const valid =
		(typeof id === "string" && id !== "") || (typeof id === "number" && Number.isFinite(id));
	return valid ? `sjvair-map:settings:user:${hashId(String(id))}` : ANON_KEY;
}
