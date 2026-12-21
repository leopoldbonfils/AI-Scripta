/**
 * Scripta — Session reliability tests: temporary failures must not sign the user out, and
 * browser tabs must use the shared refresh cookie one at a time.
 */

import { test } from "node:test";
import assert from "node:assert";
import { api, ApiClientError } from "../lib/api";
import { authTokens } from "../lib/auth";
import { authService } from "../services/authService";

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("Session reliability", async (t) => {
	const originalFetch = global.fetch;
	const start = () => authTokens.setTokens({ accessToken: "expired" });
	t.afterEach(() => {
		global.fetch = originalFetch;
		authTokens.clearTokens();
	});

	await t.test("1. Network failure, timeout, 429 and 5xx during refresh keep the session", async () => {
		const failures: Array<() => Promise<Response>> = [
			async () => {
				throw new TypeError("Failed to fetch");
			},
			async () => {
				throw new DOMException("timeout", "TimeoutError");
			},
			async () => json(429, { success: false, message: "Too many requests" }),
			async () => json(503, { success: false, message: "Restarting" }),
			async () => new Response("<html>Bad gateway</html>", { status: 502 }),
		];
		for (const refresh of failures) {
			start();
			global.fetch = async (input) => (String(input).includes("/auth/refresh") ? refresh() : json(401, { success: false }));
			await assert.rejects(api.get("/movies"), (err: unknown) => {
				assert.ok(err instanceof ApiClientError);
				assert.notStrictEqual(err.statusCode, 401);
				return true;
			});
			assert.strictEqual(authService.isAuthenticated(), true);
		}
	});

	await t.test("2. A 401 from refresh ends the session", async () => {
		start();
		global.fetch = async () => json(401, { success: false, message: "Session ended" });
		await assert.rejects(api.get("/movies"));
		assert.strictEqual(authService.isAuthenticated(), false);
	});

	await t.test("3. Restoring after a reload reports a temporary problem instead of 'signed out'", async () => {
		global.fetch = async () => {
			throw new TypeError("Failed to fetch");
		};
		await assert.rejects(authService.restoreSession(), ApiClientError);
		global.fetch = async () => json(401, { success: false });
		assert.strictEqual(await authService.restoreSession(), null);
	});

	await t.test("4. Refresh waits for its turn when another tab holds the lock", async () => {
		const order: string[] = [];
		let otherTabDone: () => void = () => undefined;
		const otherTab = new Promise<void>((resolve) => (otherTabDone = resolve));
		const scope = globalThis as unknown as { window?: unknown };
		scope.window = {
			navigator: {
				locks: {
					request: async (_name: string, task: () => Promise<unknown>) => {
						await otherTab;
						return task();
					},
				},
			},
		};
		try {
			global.fetch = async () => {
				order.push("this tab refreshes");
				return json(200, { success: true, data: { accessToken: "fresh" } });
			};
			const refreshing = Promise.all([api.refreshAccessToken(), api.refreshAccessToken()]);
			await new Promise((resolve) => setTimeout(resolve, 10));
			order.push("other tab done");
			otherTabDone();
			assert.deepStrictEqual(await refreshing, ["fresh", "fresh"]);
			assert.deepStrictEqual(order, ["other tab done", "this tab refreshes"]);
		} finally {
			delete scope.window;
		}
	});
});
