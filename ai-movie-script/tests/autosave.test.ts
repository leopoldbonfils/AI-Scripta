/**
 * Scripta — Autosave engine tests (lib/autosave.ts), with a fake clock and a fake server.
 */

import { test } from "node:test";
import assert from "node:assert";
import {
	AUTOSAVE_DELAY_MS,
	AUTOSAVE_MAX_WAIT_MS,
	AutosaveEntry,
	AutosaveHandlers,
	autosaveRegistry,
	discardAutosaves,
	flushAutosaves,
	hasUnsavedChanges,
	openAutosave,
} from "../lib/autosave";
import { ApiClientError } from "../lib/api";

type Form = { title: string; body: string };
type Rec = { title: string; body: string | null; updatedAt: string };

const settle = async () => {
	for (let i = 0; i < 20; i++) await Promise.resolve();
};

test("Autosave engine", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
	const tick = async (ms: number) => {
		t.mock.timers.tick(ms);
		await settle();
	};
	let nextKey = 0;

	/** A server holding one record, answering at once unless `hold` is set. */
	const setup = (validate?: AutosaveHandlers<Form, Rec>["validate"]) => {
		discardAutosaves();
		const server = { record: { title: "T", body: "old", updatedAt: new Date(Date.now()).toISOString() } as Rec };
		const calls: Array<{ changes: Partial<Form>; base?: Partial<Form> }> = [];
		const control = { fail: null as unknown, hold: false, release: [] as Array<() => void> };
		const handlers: AutosaveHandlers<Form, Rec> = {
			read: (r) => ({ title: r.title, body: r.body ?? "" }),
			validate,
			save: async (changes, base) => {
				calls.push({ changes, base });
				if (control.hold) await new Promise<void>((resolve) => control.release.push(resolve));
				if (control.fail) throw control.fail;
				for (const [k, v] of Object.entries(changes)) (server.record as Record<string, unknown>)[k] = (v as string).trim();
				server.record = { ...server.record, updatedAt: new Date(Date.now()).toISOString() };
				return server.record;
			},
		};
		const key = `test:${nextKey++}`;
		const open = () => openAutosave<Form, Rec>(key, server.record, handlers, { title: "", body: "" });
		const entry: AutosaveEntry<Form, Rec> = open();
		const close = entry.subscribe(() => undefined);
		return { server, calls, control, entry, open, close };
	};
	const state = (e: AutosaveEntry<Form, Rec>) => e.getSnapshot().state;

	await t.test("1. Saves once after typing stops, sending only the changed field and its base", async () => {
		const { entry, calls, server } = setup();
		for (const text of ["n", "ne", "new"]) {
			entry.set({ body: text });
			await tick(300);
		}
		assert.strictEqual(calls.length, 0, "no request while typing");
		assert.strictEqual(state(entry), "pending");
		await tick(AUTOSAVE_DELAY_MS);
		assert.deepStrictEqual(calls, [{ changes: { body: "new" }, base: { body: "old" } }]);
		assert.strictEqual(server.record.body, "new");
		assert.strictEqual(state(entry), "saved");
		await tick(60_000);
		assert.strictEqual(calls.length, 1, "no duplicate saves");
	});

	await t.test("2. Someone who never pauses is still saved regularly", async () => {
		const { entry, calls } = setup();
		for (let ms = 0; ms <= AUTOSAVE_MAX_WAIT_MS + 1000; ms += 500) {
			entry.set({ body: `text ${ms}` });
			await tick(500);
		}
		assert.ok(calls.length >= 1);
	});

	await t.test("3. One request at a time; the newest text wins", async () => {
		const { entry, calls, control, server } = setup();
		control.hold = true;
		entry.set({ body: "first" });
		await tick(AUTOSAVE_DELAY_MS);
		entry.set({ body: "second" });
		await tick(AUTOSAVE_DELAY_MS);
		assert.strictEqual(calls.length, 1, "second save waits for the first");
		control.hold = false;
		control.release.forEach((r) => r());
		await settle();
		assert.deepStrictEqual(calls[1], { changes: { body: "second" }, base: { body: "first" } });
		assert.strictEqual(server.record.body, "second");
		assert.strictEqual(entry.getSnapshot().value.body, "second");
	});

	await t.test("4. A flush during a save also covers text typed since", async () => {
		const { entry, control, server } = setup();
		control.hold = true;
		entry.set({ body: "a" });
		void entry.flush();
		await settle();
		entry.set({ body: "ab" });
		const done = entry.flush();
		control.hold = false;
		control.release.forEach((r) => r());
		assert.strictEqual(await done, true);
		assert.strictEqual(server.record.body, "ab");
	});

	await t.test("5. The user's text is never rewritten by the server's trimmed copy", async () => {
		const { entry, calls } = setup();
		entry.set({ body: "hello " });
		await tick(AUTOSAVE_DELAY_MS);
		assert.strictEqual(entry.getSnapshot().value.body, "hello ");
		await tick(60_000);
		assert.strictEqual(calls.length, 1);
	});

	await t.test("6. Offline: keeps the text, retries with growing delays, then saves", async () => {
		const { entry, calls, control, server } = setup();
		control.fail = new ApiClientError("offline", 0);
		entry.set({ body: "kept" });
		await tick(AUTOSAVE_DELAY_MS);
		assert.strictEqual(state(entry), "error");
		assert.ok(hasUnsavedChanges());
		await tick(2000);
		assert.strictEqual(calls.length, 2);
		await tick(2000);
		assert.strictEqual(calls.length, 2, "second retry waits longer");
		control.fail = null;
		await tick(2000);
		assert.strictEqual(server.record.body, "kept");
		assert.strictEqual(state(entry), "saved");
	});

	await t.test("7. A rejected save is not repeated until the text changes", async () => {
		const { entry, calls, control } = setup();
		control.fail = new ApiClientError("Name already used", 409, undefined, undefined, "DUPLICATE_CHARACTER");
		entry.set({ title: "Dup" });
		await tick(AUTOSAVE_DELAY_MS);
		await tick(120_000);
		assert.strictEqual(calls.length, 1);
		assert.strictEqual(entry.getSnapshot().error, "Name already used");
		control.fail = null;
		entry.set({ title: "Unique" });
		await tick(AUTOSAVE_DELAY_MS);
		assert.strictEqual(state(entry), "saved");
	});

	await t.test("8. Conflict: nothing is overwritten until the user chooses", async () => {
		for (const keep of ["mine", "theirs"] as const) {
			const { entry, calls, control, server } = setup();
			server.record = { ...server.record, body: "other tab", updatedAt: new Date(Date.now() + 5000).toISOString() };
			control.fail = new ApiClientError("changed", 409, undefined, undefined, "EDIT_CONFLICT", { current: server.record });
			entry.set({ body: "this tab" });
			await tick(AUTOSAVE_DELAY_MS);
			entry.set({ body: "this tab, more" });
			await tick(60_000);
			assert.strictEqual(state(entry), "conflict");
			assert.strictEqual(calls.length, 1);
			control.fail = null;
			await entry.resolveConflict(keep);
			await settle();
			const expected = keep === "mine" ? "this tab, more" : "other tab";
			assert.strictEqual(entry.getSnapshot().value.body, expected);
			assert.strictEqual(server.record.body, expected);
			if (keep === "mine") assert.strictEqual(calls[1]!.base, undefined);
			assert.strictEqual(hasUnsavedChanges(), false);
		}
	});

	await t.test("9. Invalid fields are held back, valid ones are saved", async () => {
		const { entry, calls } = setup((v) => (v.title.trim() ? {} : { title: "Title is required" }));
		entry.set({ title: "", body: "fine" });
		await tick(AUTOSAVE_DELAY_MS);
		assert.deepStrictEqual(calls.map((c) => c.changes), [{ body: "fine" }]);
		assert.strictEqual(state(entry), "invalid");
		assert.strictEqual(entry.getSnapshot().error, "Title is required");
	});

	await t.test("10. Newer server data is shown, but never over unsaved typing or from a late answer", async () => {
		const { entry, server } = setup();
		const at = (s: number) => new Date(Date.now() + s * 1000).toISOString();
		entry.set({ body: "typing" });
		entry.adopt({ title: "Renamed elsewhere", body: "AI text", updatedAt: at(1) });
		assert.deepStrictEqual(entry.getSnapshot().value, { title: "Renamed elsewhere", body: "typing" });
		entry.adopt({ ...server.record, title: "Outdated", updatedAt: at(0) });
		assert.strictEqual(entry.getSnapshot().value.title, "Renamed elsewhere");
	});

	await t.test("11. Leaving the page saves at once and frees the form", async () => {
		const { entry, server, close, open } = setup();
		entry.set({ body: "just typed" });
		close();
		await settle();
		assert.strictEqual(server.record.body, "just typed");
		assert.notStrictEqual(open(), entry);
	});

	await t.test("12. Leaving while offline keeps the text for the next visit and keeps retrying", async () => {
		const { entry, server, close, open, control } = setup();
		control.fail = new ApiClientError("offline", 0);
		entry.set({ body: "do not lose me" });
		close();
		await settle();
		assert.ok(autosaveRegistry.getSnapshot().strandedError);
		assert.strictEqual(open().getSnapshot().value.body, "do not lose me");
		control.fail = null;
		await tick(5000);
		assert.strictEqual(server.record.body, "do not lose me");
		assert.strictEqual(autosaveRegistry.getSnapshot().strandedError, null);
	});

	await t.test("13. Cancel puts back what was there when the form was opened", async () => {
		const { entry, server } = setup();
		entry.set({ body: "changed" });
		await tick(AUTOSAVE_DELAY_MS);
		assert.strictEqual(entry.getSnapshot().canRevert, true);
		entry.revert();
		await flushAutosaves();
		assert.strictEqual(server.record.body, "old");
	});

	await t.test("14. Discarded forms never save", async () => {
		const { entry, calls } = setup();
		entry.set({ body: "x" });
		discardAutosaves("test:");
		await tick(60_000);
		assert.strictEqual(calls.length, 0);
		assert.strictEqual(hasUnsavedChanges(), false);
	});

	discardAutosaves();
});
