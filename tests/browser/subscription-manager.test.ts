import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "vitest/browser";
import "../../src/app.css";
import MonitorSubscriptionManager from "$lib/monitors/components/MonitorSubscriptionManager.svelte";
import { subscribe, unsubscribe } from "@sjvair/sdk/account";
import { loadSubscriptionLevel } from "$lib/monitors/subscriptions";

// Never the real calls: they write a person's alerts.
vi.mock("@sjvair/sdk/account", () => ({ subscribe: vi.fn(), unsubscribe: vi.fn() }));

vi.mock("$lib/monitors/subscriptions", () => ({
	getApiToken: () => "t",
	loadSubscriptionLevel: vi.fn()
}));

vi.mock("$lib/monitors/monitors.svelte.js", () => ({
	monitorsManager: {
		meta: {
			entryType: () => ({
				scale: { levels: [{ key: "unhealthy", label: "Unhealthy", color: "#f00" }] }
			})
		}
	}
}));

const loadMock = vi.mocked(loadSubscriptionLevel);
const unhandled = vi.fn();
const onUnhandled = (event: PromiseRejectionEvent) => {
	event.preventDefault();
	unhandled(event);
};

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	loadMock.mockReset();
	unhandled.mockReset();
	errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
	window.addEventListener("unhandledrejection", onUnhandled);
});

afterEach(() => {
	window.removeEventListener("unhandledrejection", onUnhandled);
	errorSpy.mockRestore();
});

describe("MonitorSubscriptionManager load errors", () => {
	it("shows an error with Try again, and recovers on retry", async () => {
		loadMock.mockRejectedValueOnce(new Error("500"));
		render(MonitorSubscriptionManager, { monitorId: "m1" });

		await expect.element(page.getByText("Couldn't load your alert settings.")).toBeVisible();
		await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(unhandled).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalledTimes(1);

		loadMock.mockResolvedValueOnce("unhealthy");
		await page.getByRole("button", { name: "Try again" }).click();
		await expect.element(page.getByText("Manage Subscription")).toBeVisible();
		await expect
			.element(page.getByText("Couldn't load your alert settings."))
			.not.toBeInTheDocument();
	});

	it("shows nothing and logs nothing when the load is aborted by unmount", async () => {
		loadMock.mockImplementation(
			(_id, options) =>
				new Promise((_resolve, reject) => {
					options?.signal?.addEventListener("abort", () => reject(options.signal?.reason));
				})
		);
		const screen = await render(MonitorSubscriptionManager, { monitorId: "m1" });
		screen.unmount();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(document.body.textContent).not.toContain("Couldn't load");
		expect(errorSpy).not.toHaveBeenCalled();
		expect(unhandled).not.toHaveBeenCalled();
	});
});

describe("MonitorSubscriptionManager and the logged-in user", () => {
	it("doesn't reload when told the user changed", async () => {
		const { currentUser, monitorMapUserChanged } = await import("$lib/user.svelte.js");
		// The real loader reads the token (and so the user) before its first await.
		loadMock.mockImplementation(() => {
			currentUser();
			return Promise.resolve("unhealthy");
		});
		render(MonitorSubscriptionManager, { monitorId: "m1" });
		await expect.element(page.getByText("Manage Subscription")).toBeVisible();

		monitorMapUserChanged();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(loadMock).toHaveBeenCalledTimes(1);
	});
});

describe("MonitorSubscriptionManager saving", () => {
	it("says so when subscribing fails, and clears it once a save works", async () => {
		loadMock.mockResolvedValue(null);
		vi.mocked(subscribe).mockRejectedValueOnce(new Error("500"));
		render(MonitorSubscriptionManager, { monitorId: "m1" });
		const toggle = page.getByRole("button", { name: "Subscribe to Alerts" });
		await expect.element(toggle).toBeEnabled();

		await toggle.click();
		await page.getByRole("button", { name: "Unhealthy" }).click();
		await expect
			.element(page.getByRole("alert"))
			.toHaveTextContent("Couldn't save your alert settings.");
		await expect.element(toggle).toBeVisible();

		vi.mocked(subscribe).mockResolvedValueOnce(undefined as never);
		await toggle.click();
		await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
		await page.getByRole("button", { name: "Unhealthy" }).click();
		await expect.element(page.getByText("Manage Subscription")).toBeVisible();
	});

	it("says so when unsubscribing fails, and keeps the subscription", async () => {
		loadMock.mockResolvedValue("unhealthy");
		vi.mocked(unsubscribe).mockRejectedValueOnce(new Error("500"));
		render(MonitorSubscriptionManager, { monitorId: "m1" });
		await page.getByRole("button", { name: "Manage Subscription" }).click();
		await page.getByRole("button", { name: "Unsubscribe" }).click();

		await expect.element(page.getByRole("alert")).toBeVisible();
		await expect.element(page.getByText("Manage Subscription")).toBeVisible();
	});
});
