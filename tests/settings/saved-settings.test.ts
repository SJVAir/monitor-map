import { describe, expect, it } from "vitest";
import { createSavedSettings } from "../../src/lib/settings/saved-settings.svelte";
import { ANON_KEY, settingsKey } from "../../src/lib/settings/key";
import { serializeEntry } from "../../src/lib/settings/entry";
import type { SettingsStorage } from "../../src/lib/settings/storage";

type U = { is_authenticated?: unknown; id?: unknown } | undefined;

function memory() {
	const data = new Map<string, string>();
	const storage: SettingsStorage = {
		getItem: (k) => data.get(k) ?? null,
		setItem: (k, v) => void data.set(k, v),
		removeItem: (k) => void data.delete(k)
	};
	return { data, storage };
}

const signedIn = { is_authenticated: true, id: "7" };
const userKey = settingsKey(signedIn);

describe("createSavedSettings", () => {
	it("merges saves into the anonymous entry", () => {
		const { data, storage } = memory();
		const s = createSavedSettings(storage, () => undefined);
		s.save({ wind: true });
		s.save({ pollutant: "o3" });
		expect(data.get(ANON_KEY)).toBe(serializeEntry({ wind: true, pollutant: "o3" }));
		expect(s.read()).toEqual({ wind: true, pollutant: "o3" });
	});

	it("clears the entry", () => {
		const { data, storage } = memory();
		const s = createSavedSettings(storage, () => undefined);
		s.save({ wind: true });
		s.clear();
		expect(data.has(ANON_KEY)).toBe(false);
		expect(s.read()).toEqual({});
	});

	it("clears a user's entry to an empty one, so the anonymous entry isn't copied back", () => {
		const { data, storage } = memory();
		data.set(ANON_KEY, serializeEntry({ wind: true }));
		data.set(userKey, serializeEntry({ fireAndSmoke: false }));
		const s = createSavedSettings(storage, () => signedIn);
		s.clear();
		expect(data.get(userKey)).toBe(serializeEntry({}));
		expect(s.read()).toEqual({});
		expect(data.get(ANON_KEY)).toBe(serializeEntry({ wind: true }));
	});

	it("replaces the whole entry", () => {
		const { data, storage } = memory();
		const s = createSavedSettings(storage, () => undefined);
		s.save({ wind: true, pollutant: "o3" });
		s.replace({ wind: false });
		expect(data.get(ANON_KEY)).toBe(serializeEntry({ wind: false }));
	});

	it("copies the anonymous entry to a first-time user", () => {
		const { data, storage } = memory();
		const anon = serializeEntry({ wind: true });
		data.set(ANON_KEY, anon);
		const s = createSavedSettings(storage, () => signedIn);
		expect(s.read()).toEqual({ wind: true });
		expect(data.get(userKey)).toBe(anon);
		expect(data.get(ANON_KEY)).toBe(anon);
	});

	it("reads a user's own entry, not the anonymous one", () => {
		const { data, storage } = memory();
		data.set(ANON_KEY, serializeEntry({ wind: true }));
		data.set(userKey, serializeEntry({ wind: false }));
		const s = createSavedSettings(storage, () => signedIn);
		expect(s.read()).toEqual({ wind: false });
	});

	it("reads {} for an unreadable user entry and leaves it alone", () => {
		const { data, storage } = memory();
		data.set(ANON_KEY, serializeEntry({ wind: true }));
		data.set(userKey, "not json");
		const s = createSavedSettings(storage, () => signedIn);
		expect(s.read()).toEqual({});
		expect(data.get(userKey)).toBe("not json");
	});

	it("follows the user function for its key", () => {
		const { storage } = memory();
		let user: U = undefined;
		const s = createSavedSettings(storage, () => user);
		expect(s.key).toBe(ANON_KEY);
		user = signedIn;
		expect(s.key).toBe(userKey);
	});

	it("never throws when storage does", () => {
		const boom = () => {
			throw new Error("blocked");
		};
		const s = createSavedSettings(
			{ getItem: boom, setItem: boom, removeItem: boom },
			() => signedIn
		);
		expect(s.read()).toEqual({});
		expect(() => s.save({ wind: true })).not.toThrow();
		expect(() => s.replace({ wind: true })).not.toThrow();
		expect(() => s.clear()).not.toThrow();
	});
});
