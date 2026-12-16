export type SavedValues = Record<string, boolean | string>;

export function parseEntry(raw: string | null): SavedValues | null {
	if (raw === null) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null) return null;
	const { v, values } = parsed as { v?: unknown; values?: unknown };
	if (v !== 1 || typeof values !== "object" || values === null || Array.isArray(values)) {
		return null;
	}
	for (const value of Object.values(values)) {
		if (typeof value !== "boolean" && typeof value !== "string") return null;
	}
	return values as SavedValues;
}

export function serializeEntry(values: SavedValues): string {
	return JSON.stringify({ v: 1, values });
}
