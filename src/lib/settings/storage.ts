export interface SettingsStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export function resolveStorage(
	option: boolean | { storage?: SettingsStorage } | undefined
): SettingsStorage | null {
	if (!option) return null;
	if (typeof option === "object" && option.storage) return option.storage;
	try {
		return (globalThis.localStorage as SettingsStorage | undefined) ?? null;
	} catch {
		return null;
	}
}

export function readItem(storage: SettingsStorage, key: string): string | null {
	try {
		return storage.getItem(key);
	} catch {
		return null;
	}
}

export function writeItem(storage: SettingsStorage, key: string, value: string): void {
	try {
		storage.setItem(key, value);
	} catch {
		// Quota or a blocked store: saving is best effort.
	}
}

export function removeItem(storage: SettingsStorage, key: string): void {
	try {
		storage.removeItem(key);
	} catch {
		// Best effort.
	}
}
