import type { RouterApi, Routes } from "sv-router";

/** The real sv-router the spec made, for the map stand-in. */
export const router: { current?: RouterApi<Routes> } = {};
