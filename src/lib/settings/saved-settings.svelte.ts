import { monitorMapConfig, type MonitorMapConfig } from "../config.svelte.js";
import { currentUser } from "../user.svelte.js";
import { parseEntry, serializeEntry, type SavedValues } from "./entry";
import { ANON_KEY, settingsKey } from "./key";
import { readItem, removeItem, resolveStorage, writeItem, type SettingsStorage } from "./storage";

export interface SavedSettings {
	/** The current person's key; reactive (follows currentUser()). */
	readonly key: string;
	/** The entry under `key`. With none and a user key: a copy of the anonymous entry, written under `key`. `{}` when nothing is saved or the entry is unreadable. */
	read(): SavedValues;
	/** Merges `changes` into the entry under `key` and writes it. */
	save(changes: SavedValues): void;
	/** Writes `values` as the whole entry under `key` (after pruning). */
	replace(values: SavedValues): void;
	/**
	 * Empties what's saved under `key`: removes the anonymous entry; for a user key, writes an empty
	 * entry, so "no entry" keeps meaning "never signed in on this device" and `read()` doesn't copy
	 * the anonymous entry back.
	 */
	clear(): void;
}

type UserLike = { is_authenticated?: unknown; id?: unknown } | undefined;

/** Keeps only the values an entry may hold. */
function prune(values: SavedValues): SavedValues {
	const out: SavedValues = {};
	for (const [name, value] of Object.entries(values)) {
		if (typeof value === "boolean" || typeof value === "string") out[name] = value;
	}
	return out;
}

export function createSavedSettings(storage: SettingsStorage, user: () => UserLike): SavedSettings {
	const keyNow = () => settingsKey(user());

	function read(): SavedValues {
		const key = keyNow();
		const raw = readItem(storage, key);
		if (raw === null && key !== ANON_KEY) {
			const anon = readItem(storage, ANON_KEY);
			const values = parseEntry(anon);
			if (values) {
				writeItem(storage, key, serializeEntry(prune(values)));
				return prune(values);
			}
			return {};
		}
		return parseEntry(raw) ?? {};
	}

	function replace(values: SavedValues): void {
		writeItem(storage, keyNow(), serializeEntry(prune(values)));
	}

	return {
		get key() {
			return keyNow();
		},
		read,
		save(changes) {
			const key = keyNow();
			const base = parseEntry(readItem(storage, key)) ?? {};
			writeItem(storage, key, serializeEntry(prune({ ...base, ...changes })));
		},
		replace,
		clear() {
			const key = keyNow();
			if (key === ANON_KEY) removeItem(storage, key);
			else writeItem(storage, key, serializeEntry({}));
		}
	};
}

let made: { config: MonitorMapConfig; store: SavedSettings | null } | null = null;

/** The store for the current configuration; `null` when saving is off or nothing is configured. */
export function savedSettings(): SavedSettings | null {
	let config: MonitorMapConfig;
	try {
		config = monitorMapConfig();
	} catch {
		return null;
	}
	if (made?.config !== config) {
		const storage = resolveStorage(config.savedSettings);
		made = { config, store: storage ? createSavedSettings(storage, currentUser) : null };
	}
	return made.store;
}

/**
 * Whose entry is in `mapOptions` now, and its keys: module state, so a remount of the layout with
 * the same key doesn't read it again, and a switch of person knows which keys to put back.
 */
export const appliedSettings: { key: string | null; keys: string[] } = { key: null, keys: [] };
