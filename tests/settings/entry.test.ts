import { describe, expect, it } from "vitest";
import { parseEntry, serializeEntry } from "../../src/lib/settings/entry";

describe("entry", () => {
	it("round-trips", () => {
		expect(parseEntry(serializeEntry({ wind: true, pollutant: "o3" }))).toEqual({
			wind: true,
			pollutant: "o3"
		});
	});

	it("serializes in a fixed shape", () => {
		expect(serializeEntry({ wind: true })).toBe('{"v":1,"values":{"wind":true}}');
	});

	it.each([
		null,
		"not json",
		'{"v":2,"values":{}}',
		'{"v":1}',
		'{"v":1,"values":[]}',
		'{"v":1,"values":{"a":{"b":1}}}',
		'{"v":1,"values":{"a":null}}',
		'{"v":1,"values":{"a":3}}'
	])("rejects %s", (raw) => {
		expect(parseEntry(raw)).toBeNull();
	});
});
