import { afterEach, describe, expect, it } from "vitest";
import {
	readItem,
	removeItem,
	resolveStorage,
	writeItem,
	type SettingsStorage
} from "../../src/lib/settings/storage";

const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

afterEach(() => {
	if (original) Object.defineProperty(globalThis, "localStorage", original);
	else delete (globalThis as { localStorage?: unknown }).localStorage;
});

const throwing: SettingsStorage = {
	getItem() {
		throw new DOMException("quota", "QuotaExceededError");
	},
	setItem() {
		throw new DOMException("quota", "QuotaExceededError");
	},
	removeItem() {
		throw new DOMException("quota", "QuotaExceededError");
	}
};

describe("resolveStorage", () => {
	it("is null for undefined and false", () => {
		expect(resolveStorage(undefined)).toBeNull();
		expect(resolveStorage(false)).toBeNull();
	});

	it("uses a given storage", () => {
		const s = { ...throwing };
		expect(resolveStorage({ storage: s })).toBe(s);
	});

	it("is null when reaching localStorage throws", () => {
		Object.defineProperty(globalThis, "localStorage", {
			get() {
				throw new DOMException("denied");
			},
			configurable: true
		});
		expect(resolveStorage(true)).toBeNull();
	});

	it("is localStorage when it is reachable", () => {
		const fake = { ...throwing };
		Object.defineProperty(globalThis, "localStorage", {
			value: fake,
			configurable: true,
			writable: true
		});
		expect(resolveStorage(true)).toBe(fake);
	});
});

describe("item helpers", () => {
	it("swallow exceptions", () => {
		expect(readItem(throwing, "k")).toBeNull();
		expect(() => writeItem(throwing, "k", "v")).not.toThrow();
		expect(() => removeItem(throwing, "k")).not.toThrow();
	});
});
