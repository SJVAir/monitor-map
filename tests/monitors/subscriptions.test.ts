import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PANEL_TIME_LIMIT_MS } from "$lib/abort";
import { getApiToken, loadSubscriptionLevel } from "$lib/monitors/subscriptions.js";

const account = vi.hoisted(() => ({ getSubscriptions: vi.fn() }));
vi.mock("@sjvair/sdk/account", () => account);

const g = globalThis as unknown as Record<string, unknown>;

beforeEach(() => {
	account.getSubscriptions.mockReset();
});

afterEach(() => {
	delete g["USER"];
});

describe("getApiToken", () => {
	it("is undefined with no USER", () => {
		expect(getApiToken()).toBeUndefined();
	});

	it("is undefined with an empty api_token", () => {
		g["USER"] = { api_token: "" };
		expect(getApiToken()).toBeUndefined();
	});

	it("is undefined with no api_token", () => {
		g["USER"] = {};
		expect(getApiToken()).toBeUndefined();
	});

	it("returns the api_token", () => {
		g["USER"] = { api_token: "abc" };
		expect(getApiToken()).toBe("abc");
	});
});

describe("loadSubscriptionLevel", () => {
	it("passes the token and signal, and returns the matching level", async () => {
		const { signal } = new AbortController();
		account.getSubscriptions.mockResolvedValue([
			{ monitor: "m0", level: "hazardous" },
			{ monitor: "m1", level: "unhealthy" }
		]);
		await expect(loadSubscriptionLevel("m1", { signal })).resolves.toBe("unhealthy");
		expect(account.getSubscriptions).toHaveBeenCalledWith(undefined, {
			signal: expect.any(AbortSignal)
		});
	});

	it("cancels the request when the caller aborts", async () => {
		account.getSubscriptions.mockReturnValue(new Promise(() => {}));
		const controller = new AbortController();
		const promise = loadSubscriptionLevel("m1", { signal: controller.signal });
		controller.abort("closed");
		await expect(promise).rejects.toBe("closed");
		expect(account.getSubscriptions.mock.calls[0][1].signal.aborted).toBe(true);
	});

	it("rejects at the time limit", async () => {
		vi.useFakeTimers();
		account.getSubscriptions.mockReturnValue(new Promise(() => {}));
		const outcome = vi.fn();
		loadSubscriptionLevel("m1").catch(outcome);
		await vi.advanceTimersByTimeAsync(PANEL_TIME_LIMIT_MS);
		vi.useRealTimers();
		expect(outcome).toHaveBeenCalledWith(expect.objectContaining({ name: "TimeoutError" }));
	});

	it("returns null when no subscription matches", async () => {
		account.getSubscriptions.mockResolvedValue([{ monitor: "m0", level: "hazardous" }]);
		await expect(loadSubscriptionLevel("m1")).resolves.toBeNull();
	});
});
