/** Stands in for the monitors manager and the monitors switch, in `PollutantUrlMap.svelte`. */
class FakeMap {
	pollutant: "pm25" | "o3" | null = $state(null);
	initialized = $state(false);
	monitorsOn = $state(true);

	setPollutant(pollutant: "pm25" | "o3") {
		this.pollutant = pollutant;
	}

	/** The monitors have loaded, as `init()` leaves them. */
	loaded(pollutant: "pm25" | "o3") {
		this.pollutant = pollutant;
		this.initialized = true;
	}

	reset() {
		this.pollutant = null;
		this.initialized = false;
		this.monitorsOn = true;
	}
}

export const fakeMap = new FakeMap();
