/**
 * Scripta — The "redirect" parameter after sign-in or sign-up may only lead to a page on this site.
 */

import { test } from "node:test";
import assert from "node:assert";
import { DEFAULT_REDIRECT, safeRedirectPath } from "../lib/safeRedirect";

test("Safe redirect after sign-in", async (t) => {
	await t.test("1. Keeps internal return addresses unchanged", () => {
		for (const path of [
			"/movies",
			"/movies?search=a",
			"/movies?search=The%20Last%20Signal&status=COMPLETED&page=2",
			"/movies/0c53d906-747a-4ad8-bbd8-35fbd1dddb59/screenplay",
			"/movies/abc/idea?develop=1",
			"/create",
			"/account#profile",
			"/",
		]) {
			assert.strictEqual(safeRedirectPath(path), path, path);
		}
	});

	await t.test("2. Blocks the three bypasses confirmed in the browser", () => {
		for (const attack of ["//attacker.example/login", "/\\attacker.example/login", "/\t/attacker.example"]) {
			assert.strictEqual(safeRedirectPath(attack), DEFAULT_REDIRECT, JSON.stringify(attack));
		}
	});

	await t.test("3. Blocks other ways to reach another site", () => {
		const attacks = [
			// Full and protocol-relative URLs
			"https://attacker.example",
			"http://attacker.example/movies",
			"HTTPS://attacker.example",
			"//attacker.example",
			"///attacker.example",
			"////attacker.example/x",
			"//attacker.example:443@x",
			// Backslashes, which browsers treat like "/"
			"\\\\attacker.example",
			"\\/attacker.example",
			"/\\/attacker.example",
			"/movies\\..\\..\\\\attacker.example",
			// Characters browsers strip from URLs
			"/\n/attacker.example",
			"/\r/attacker.example",
			"/\u0000/attacker.example",
			"/\u007f/attacker.example",
			" //attacker.example",
			"\t//attacker.example",
			// Percent-encoded and double-encoded versions
			"/%2F/attacker.example",
			"/%2f%2fattacker.example",
			"%2F%2Fattacker.example",
			"/%5Cattacker.example",
			"/%5cattacker.example",
			"/%09/attacker.example",
			"/%0A/attacker.example",
			"/%252F%252Fattacker.example",
			"/%25252F%25252Fattacker.example",
			"/%E0%A4%A", // broken encoding
			// Other schemes and odd forms
			"javascript:alert(1)",
			"JavaScript:alert(1)",
			"data:text/html,<script>alert(1)</script>",
			"vbscript:msgbox(1)",
			"attacker.example",
			"movies",
			"@attacker.example",
			"",
			"/" + "a".repeat(3000),
		];
		for (const attack of attacks) {
			assert.strictEqual(safeRedirectPath(attack), DEFAULT_REDIRECT, JSON.stringify(attack));
		}
	});

	await t.test("4. Missing values and a custom fallback", () => {
		assert.strictEqual(safeRedirectPath(null), DEFAULT_REDIRECT);
		assert.strictEqual(safeRedirectPath(undefined), DEFAULT_REDIRECT);
		assert.strictEqual(safeRedirectPath("//attacker.example", "/create"), "/create");
	});

	await t.test("5. Every accepted value stays on this site when the browser resolves it", () => {
		const site = "https://scripta.example";
		const inputs = ["/movies", "/a/../b", "/./movies", "/movies/%2E%2E/x", "/movies?next=//attacker.example", "/#//attacker.example"];
		for (const input of inputs) {
			const result = safeRedirectPath(input);
			assert.strictEqual(new URL(result, site).origin, site, input);
			assert.ok(result.startsWith("/") && !result.startsWith("//"), input);
		}
	});
});
