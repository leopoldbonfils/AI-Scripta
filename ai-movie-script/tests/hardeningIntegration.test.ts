/**
 * FilmForge AI — API client hardening: timeouts, export download refresh, error codes.
 */
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { api, ApiClientError } from "../lib/api";
import { authTokens } from "../lib/auth";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("API client hardening", () => {
	const originalFetch = global.fetch;

	beforeEach(() => {
		authTokens.setTokens({ accessToken: "hardening-access-token" });
	});

	afterEach(() => {
		global.fetch = originalFetch;
		authTokens.clearTokens();
	});

	test("1. api.request enforces request timeouts with statusCode 408", async () => {
		global.fetch = async (_url, init) =>
			new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted due to timeout", "AbortError")), {
					once: true,
				});
			});

		await assert.rejects(
			() => api.get("/ai/quota", { timeoutMs: 30 }),
			(err: unknown) => err instanceof ApiClientError && err.statusCode === 408 && err.message.toLowerCase().includes("timed out")
		);
	});

	test("2. Backend error codes and details are exposed on ApiClientError", async () => {
		global.fetch = async () =>
			json(
				{ success: false, message: "Scene 3 already has text.", data: null, error: { code: "CONFIRM_REPLACE_SCENE", details: { writtenScenes: 2 } } },
				409
			);
		await assert.rejects(
			() => api.post("/ai/generations/g1/apply", {}),
			(err: unknown) =>
				err instanceof ApiClientError &&
				err.statusCode === 409 &&
				err.code === "CONFIRM_REPLACE_SCENE" &&
				(err.details as { writtenScenes: number }).writtenScenes === 2
		);
	});

	test("3. Export download refreshes an expired token once, then gives up (no infinite loop)", async () => {
		let downloads = 0;
		let refreshes = 0;
		global.fetch = async (input, init) => {
			const url = String(input);
			if (url.includes("/auth/refresh")) {
				refreshes++;
				assert.strictEqual(init?.credentials, "include");
				return json({ success: true, data: { accessToken: "fresh" } });
			}
			downloads++;
			assert.strictEqual(init?.credentials, "include");
			return new Response("expired", { status: 401 });
		};

		await assert.rejects(
			() => api.downloadBlob("/screenplays/s1/export/pdf"),
			(err: unknown) => err instanceof ApiClientError && err.statusCode === 401
		);
		assert.strictEqual(downloads, 2);
		assert.strictEqual(refreshes, 1);
	});

	test("4. Export download sends query options and returns the file", async () => {
		let capturedUrl = "";
		global.fetch = async (input) => {
			capturedUrl = String(input);
			return new Response(new Blob(["%PDF-1.4"]), { status: 200, headers: { "Content-Type": "application/pdf" } });
		};
		const blob = await api.downloadBlob("/screenplays/s1/export/pdf", { includeTitlePage: "true", versionId: undefined });
		assert.ok(capturedUrl.endsWith("/screenplays/s1/export/pdf?includeTitlePage=true"));
		assert.strictEqual(await blob.text(), "%PDF-1.4");
	});
});
