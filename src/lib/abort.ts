export type SignalOptions = { signal?: AbortSignal };

/**
 * A signal that aborts as soon as any input does, with that input's reason. Already aborted if
 * any input is. Undefined inputs are ignored. Call `dispose()` to drop the listeners.
 */
export function anySignal(...signals: Array<AbortSignal | undefined>): {
	signal: AbortSignal;
	dispose(): void;
} {
	const controller = new AbortController();
	const cleanups: Array<() => void> = [];
	const dispose = () => {
		for (const cleanup of cleanups.splice(0)) cleanup();
	};

	for (const input of signals) {
		if (!input) continue;
		if (input.aborted) {
			controller.abort(input.reason);
			dispose();
			break;
		}
		const onAbort = () => {
			controller.abort(input.reason);
			dispose();
		};
		input.addEventListener("abort", onAbort, { once: true });
		cleanups.push(() => input.removeEventListener("abort", onAbort));
	}

	return { signal: controller.signal, dispose };
}

/**
 * Settles like `promise`, unless `signal` aborts first, in which case it rejects with
 * `signal.reason`. The inner promise's later outcome is swallowed.
 */
export function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
	if (!signal) return promise;
	if (signal.aborted) {
		promise.catch(() => {});
		return Promise.reject(signal.reason);
	}
	return new Promise<T>((resolve, reject) => {
		const onAbort = () => reject(signal.reason);
		signal.addEventListener("abort", onAbort, { once: true });
		promise.then(
			(value) => {
				signal.removeEventListener("abort", onAbort);
				resolve(value);
			},
			(error) => {
				signal.removeEventListener("abort", onAbort);
				reject(error);
			}
		);
	});
}

/** How long the monitor panel and the alert settings wait for an answer. */
export const PANEL_TIME_LIMIT_MS = 15_000;

/** How long the chart waits: a month of readings is several hundred kilobytes. */
export const CHART_TIME_LIMIT_MS = 30_000;

/**
 * Settles like `run`, unless it takes longer than `ms`: then it rejects with a `TimeoutError`, even
 * if the request ignores the signal it was given. `signal` is the caller's own; when it aborts first
 * this rejects with its reason, and it is never aborted by the limit, so a caller can tell the two
 * apart by `signal.aborted`.
 */
export async function withTimeLimit<T>(
	ms: number,
	run: (signal: AbortSignal) => Promise<T>,
	signal?: AbortSignal
): Promise<T> {
	const limit = new AbortController();
	const timer = setTimeout(
		() => limit.abort(new DOMException(`No answer after ${ms / 1000} seconds`, "TimeoutError")),
		ms
	);
	const combined = anySignal(signal, limit.signal);
	try {
		return await untilAborted(run(combined.signal), combined.signal);
	} finally {
		clearTimeout(timer);
		combined.dispose();
	}
}
