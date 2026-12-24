import { test } from "node:test";
import assert from "node:assert";
import { joinIdeaPages, splitIdeaPages } from "../lib/ideaPages";

test("idea pages survive the server's trimming of saved text", () => {
	const pageSets = [
		["A single page"],
		["First page", ""],
		["", "Second page"],
		["First page", "", "Third page"],
		["First page\n", "\nSecond page"],
		["", ""],
	];

	for (const pages of pageSets) {
		assert.deepStrictEqual(splitIdeaPages(joinIdeaPages(pages).trim()), pages);
	}
});
