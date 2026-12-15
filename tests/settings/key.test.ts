import { describe, expect, it } from "vitest";
import { ANON_KEY, hashId, settingsKey } from "../../src/lib/settings/key";

describe("settingsKey", () => {
	it("is the anonymous key unless signed in with a usable id", () => {
		expect(settingsKey(undefined)).toBe(ANON_KEY);
		expect(settingsKey({ is_authenticated: false, id: "7" })).toBe(ANON_KEY);
		expect(settingsKey({ is_authenticated: true, id: "" })).toBe(ANON_KEY);
		expect(settingsKey({ is_authenticated: true })).toBe(ANON_KEY);
	});

	it("hashes the id the same for a string or a number", () => {
		const key = settingsKey({ is_authenticated: true, id: "7" });
		expect(key).toBe(settingsKey({ is_authenticated: true, id: 7 }));
		expect(key).toMatch(/^sjvair-map:settings:user:[0-9a-f]{14}$/);
	});

	it("does not contain the id", () => {
		expect(settingsKey({ is_authenticated: true, id: "123456" })).not.toContain("123456");
	});

	it("gives different ids different keys", () => {
		expect(settingsKey({ is_authenticated: true, id: "1" })).not.toBe(
			settingsKey({ is_authenticated: true, id: "2" })
		);
		expect(hashId("abc")).toBe(hashId("abc"));
	});

	it("keeps the hash stable so saved user entries are not orphaned", () => {
		expect(hashId("abc")).toBe("11f9f91ac18c8d");
		expect(hashId("7")).toBe("016bdd3ff4fe1b");
	});
});
