import { getSubscriptions } from "@sjvair/sdk/account";
import { PANEL_TIME_LIMIT_MS, withTimeLimit, type SignalOptions } from "$lib/abort";
import { currentUser } from "$lib/user.svelte.js";

export function getApiToken(): string | undefined {
	const token = currentUser()?.api_token;
	return typeof token === "string" && token !== "" ? token : undefined;
}

export async function loadSubscriptionLevel(
	monitorId: string,
	options?: SignalOptions
): Promise<string | null> {
	const subscriptions = await withTimeLimit(
		PANEL_TIME_LIMIT_MS,
		(signal) => getSubscriptions(getApiToken(), { signal }),
		options?.signal
	);
	return subscriptions.find((s) => s.monitor === monitorId)?.level ?? null;
}
