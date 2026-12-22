/**
 * Scripta — client services for the six-step workflow (mocked fetch).
 * Verifies URLs, payloads and the review-pattern contract the UI relies on.
 */
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import { ApiClientError } from "../lib/api";
import { authTokens } from "../lib/auth";
import { API_ENDPOINTS } from "../lib/constants";
import { aiService } from "../services/aiService";
import { screenplayService } from "../services/screenplayService";
import { screenplayWriterService } from "../services/screenplayWriterService";
import { errorMessage } from "../hooks/useProposal";

type Call = { url: string; method: string; body: unknown };

const json = (data: unknown, status = 200) =>
	new Response(JSON.stringify({ success: status < 400, message: "", data, error: null }), {
		status,
		headers: { "Content-Type": "application/json" },
	});

describe("Workflow client services", () => {
	const originalFetch = global.fetch;
	let calls: Call[] = [];

	const mock = (responder: (call: Call) => Response) => {
		global.fetch = async (input, init) => {
			const call = {
				url: String(input).replace("http://localhost:5000/api", ""),
				method: init?.method ?? "GET",
				body: init?.body ? JSON.parse(String(init.body)) : undefined,
			};
			calls.push(call);
			return responder(call);
		};
	};

	beforeEach(() => {
		calls = [];
		authTokens.setTokens({ accessToken: "t" });
	});

	afterEach(() => {
		global.fetch = originalFetch;
		authTokens.clearTokens();
	});

	test("1. Only the simplified endpoints exist", () => {
		assert.deepStrictEqual(Object.keys(API_ENDPOINTS).sort(), [
			"ACTS",
			"AI",
			"AUTH",
			"CHARACTERS",
			"HEALTH",
			"MOVIES",
			"SCENES",
			"SCREENPLAYS",
			"WRITE_SCREENPLAY",
		]);
		assert.strictEqual(API_ENDPOINTS.AI.GENERATE_IDEA("m1"), "/ai/movies/m1/generate-idea");
		assert.strictEqual(API_ENDPOINTS.WRITE_SCREENPLAY.START("m1"), "/movies/m1/write-screenplay/start");
	});

	test("Scripta AI chat sends the stage and conversation, and returns only the reply", async () => {
		mock(() => json({ reply: "Raise the stakes.", stage: "story" }));
		const res = await aiService.askAssistant("m1", {
			stage: "story",
			messages: [{ role: "user", content: "How do I raise the stakes?" }],
		});
		assert.strictEqual(res.reply, "Raise the stakes.");
		assert.strictEqual(API_ENDPOINTS.AI.ASSISTANT("m1"), "/ai/movies/m1/assistant");
		assert.deepStrictEqual(calls.map((c) => `${c.method} ${c.url}`), ["POST /ai/movies/m1/assistant"]);
		assert.deepStrictEqual(calls[0]?.body, { stage: "story", messages: [{ role: "user", content: "How do I raise the stakes?" }] });
	});

	test("Scripta AI chat during setup sends the unsaved form, not a movie", async () => {
		mock(() => json({ reply: "Try: Night Frequency", stage: "idea" }));
		const res = await aiService.askAssistantDraft({ title: "", genre: "Horror", idea: "A lighthouse keeper hears voices." }, [{ role: "user", content: "Suggest a title" }]);
		assert.strictEqual(res.reply, "Try: Night Frequency");
		assert.deepStrictEqual(calls.map((c) => `${c.method} ${c.url}`), ["POST /ai/assistant"]);
		assert.deepStrictEqual(calls[0]?.body, {
			draft: { title: "", genre: "Horror", idea: "A lighthouse keeper hears voices." },
			messages: [{ role: "user", content: "Suggest a title" }],
		});
	});

	test("2. Each generate call returns a proposal from the movie-scoped endpoint", async () => {
		mock(() => json({ generation: { id: "g1", status: "COMPLETED", parsedOutput: { titles: ["A"], logline: "L", coreConcept: "C", storylineDirection: "D" } } }, 201));

		const idea = await aiService.generateIdea("m1", { idea: "a radio operator", genre: "Thriller" });
		assert.strictEqual(idea.id, "g1");
		assert.strictEqual(idea.parsedOutput?.storylineDirection, "D");
		await aiService.generateStory("m1");
		await aiService.generateCharacters("m1", { count: 3 });
		await aiService.generateOutline("m1");
		await aiService.generateScene("m1", { sceneId: "s1", instructions: "tense" });
		await aiService.improveScene("m1", { sceneId: "s1", sceneContent: "INT. ROOM - DAY", action: "POLISH" });

		assert.deepStrictEqual(
			calls.map((c) => `${c.method} ${c.url}`),
			[
				"POST /ai/movies/m1/generate-idea",
				"POST /ai/movies/m1/generate-story",
				"POST /ai/movies/m1/generate-characters",
				"POST /ai/movies/m1/generate-outline",
				"POST /ai/movies/m1/generate-scene",
				"POST /ai/movies/m1/improve-scene",
			]
		);
		assert.deepStrictEqual(calls[5]?.body, { sceneId: "s1", sceneContent: "INT. ROOM - DAY", action: "POLISH" });
	});

	test("3. Accept sends the edited result and the overwrite confirmation; conflicts carry a CONFIRM_ code", async () => {
		mock((call) =>
			call.body && (call.body as { confirmOverwrite?: boolean }).confirmOverwrite
				? json({ generationId: "g1", status: "ACCEPTED", summary: { created: 2, skippedDuplicates: ["Maya"] } })
				: new Response(
						JSON.stringify({ success: false, message: "This will replace your current story.", error: { code: "CONFIRM_REPLACE_STORY" } }),
						{ status: 409, headers: { "Content-Type": "application/json" } }
					)
		);

		await assert.rejects(
			() => aiService.applyGeneration("g1", { editedOutput: { logline: "Edited" } }),
			(err: unknown) => err instanceof ApiClientError && err.code === "CONFIRM_REPLACE_STORY"
		);
		const ok = await aiService.applyGeneration("g1", { editedOutput: { logline: "Edited" }, confirmOverwrite: true });
		assert.strictEqual(ok.status, "ACCEPTED");
		assert.deepStrictEqual(ok.summary?.skippedDuplicates, ["Maya"]);
		assert.deepStrictEqual(calls[1]?.body, { editedOutput: { logline: "Edited" }, confirmOverwrite: true });
	});

	test("4. Reject and pending-proposal listing", async () => {
		mock((call) => (call.url.endsWith("/pending") ? json([{ id: "p1", generationType: "SCENE_GENERATION", parsedOutput: { sceneId: "s1" } }]) : json({ generationId: "g1", status: "REJECTED" })));
		const pending = await aiService.listPending("m1");
		assert.strictEqual(pending[0]?.id, "p1");
		await aiService.rejectGeneration("g1");
		assert.deepStrictEqual(calls.map((c) => `${c.method} ${c.url}`), ["GET /ai/movies/m1/pending", "POST /ai/generations/g1/reject"]);
	});

	test("5. Scene editing, reordering, versions and restore use the scene-based API", async () => {
		mock((call) => {
			if (call.url === "/movies/m1/screenplay") return json({ screenplay: { id: "sp1", content: "FADE IN:" }, legacyContent: null });
			if (call.url.endsWith("/restore")) return json({ restoredFromVersion: 2, restoredScenes: 3, missingScenes: [] });
			return json({});
		});
		const main = await screenplayService.getMainScreenplay("m1");
		assert.strictEqual(main.screenplay?.id, "sp1");
		await screenplayService.updateScene("s1", { content: "INT. ROOM - DAY\n\nText." });
		await screenplayService.reorderScenes("m1", ["s2", "s1"]);
		await screenplayService.saveVersion("sp1", "Draft for producers");
		const restored = await screenplayService.restoreVersion("sp1", "v2");
		assert.strictEqual(restored.restoredScenes, 3);

		assert.deepStrictEqual(
			calls.map((c) => `${c.method} ${c.url}`),
			[
				"GET /movies/m1/screenplay",
				"PUT /scenes/s1",
				"PATCH /movies/m1/scenes/reorder",
				"POST /screenplays/sp1/versions",
				"POST /screenplays/sp1/versions/v2/restore",
			]
		);
		assert.deepStrictEqual(calls[2]?.body, { sceneIds: ["s2", "s1"] });
	});

	test("6. Write entire screenplay: start, poll, cancel", async () => {
		mock(() => json({ job: { id: "j1", status: "RUNNING" }, alreadyRunning: false }, 201));
		const started = await screenplayWriterService.start("m1", "keep it short");
		assert.strictEqual(started.job.id, "j1");
		await screenplayWriterService.getLatest("m1");
		await screenplayWriterService.cancel("m1", "j1");
		assert.deepStrictEqual(
			calls.map((c) => `${c.method} ${c.url}`),
			["POST /movies/m1/write-screenplay/start", "GET /movies/m1/write-screenplay/latest", "POST /movies/m1/write-screenplay/jobs/j1/cancel"]
		);
		assert.deepStrictEqual(calls[0]?.body, { instructions: "keep it short" });
	});

	test("7. Friendly error messages for quota, offline and unknown errors", () => {
		assert.match(errorMessage(new ApiClientError("Daily AI generation limit reached", 429)), /limit/i);
		assert.match(errorMessage(new ApiClientError("x", 0)), /Cannot reach the Scripta server/);
		assert.strictEqual(errorMessage(new Error("Boom")), "Boom");
		assert.match(errorMessage("weird"), /Something went wrong/);
	});
});
