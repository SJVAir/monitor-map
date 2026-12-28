import { afterEach, describe, expect, it, vi } from "vitest";

const getMonitorEntries = vi.hoisted(() => vi.fn());
vi.mock("@sjvair/sdk", () => ({ getMonitorEntries }));

import { CHART_TIME_LIMIT_MS } from "../../src/lib/abort";
import { fetchChartData, type ChartMonitor } from "../../src/lib/data-chart/requests";

const monitor = {
	id: "m1",
	name: "Monitor",
	type: "airnow",
	data_source: { name: "AirNow" }
} as unknown as ChartMonitor;
const range = { start: "2026-10-01T00:00:00Z", end: "2026-10-02T00:00:00Z" };

afterEach(() => {
	getMonitorEntries.mockReset();
	vi.restoreAllMocks();
});

describe("fetchChartData", () => {
	it("cancels the SDK's request when the caller aborts", async () => {
		getMonitorEntries.mockReturnValue(new Promise(() => {}));
		const controller = new AbortController();
		const promise = fetchChartData(monitor, range, "pm25", { signal: controller.signal });
		controller.abort("closed");
		await expect(promise).rejects.toBe("closed");
		expect(getMonitorEntries.mock.calls[0][1].signal.aborted).toBe(true);
	});

	it("rejects at the time limit without aborting the caller's signal", async () => {
		vi.useFakeTimers();
		getMonitorEntries.mockReturnValue(new Promise(() => {}));
		const { signal } = new AbortController();
		const outcome = vi.fn();
		fetchChartData(monitor, range, "pm25", { signal }).catch(outcome);
		await vi.advanceTimersByTimeAsync(CHART_TIME_LIMIT_MS);
		vi.useRealTimers();
		expect(outcome).toHaveBeenCalledWith(expect.objectContaining({ name: "TimeoutError" }));
		expect(signal.aborted).toBe(false);
	});

	it("rejects with the abort reason when cancelled, without logging", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const controller = new AbortController();
		const reason = new Error("superseded");
		getMonitorEntries.mockImplementation(
			(_params, options: { signal: AbortSignal }) =>
				new Promise((_resolve, reject) => {
					options.signal.addEventListener("abort", () => reject(options.signal.reason));
				})
		);
		const promise = fetchChartData(monitor, range, "pm25", { signal: controller.signal });
		controller.abort(reason);
		await expect(promise).rejects.toBe(reason);
		expect(errorSpy).not.toHaveBeenCalled();
	});

	it("rejects on an ordinary failure", async () => {
		const error = new Error("500");
		getMonitorEntries.mockRejectedValue(error);
		await expect(fetchChartData(monitor, range, "pm25")).rejects.toBe(error);
	});
});
