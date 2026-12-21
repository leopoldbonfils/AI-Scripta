/**
 * Scripta — Autosave engine (no React; the hook is hooks/useAutosave.ts).
 *
 * Each open form has one entry, identified by a key such as "story:<movieId>". An entry:
 *  - saves shortly after typing stops, and only the fields that changed;
 *  - never has two saves in flight, so an older request cannot overwrite a newer one;
 *  - sends the text it started from, so the server can refuse to overwrite a change made in
 *    another tab (EDIT_CONFLICT) instead of losing it;
 *  - retries by itself after network or server trouble;
 *  - outlives its form: leaving a page saves at once, and text that could not be saved yet
 *    is kept, retried, and shown again when the form is reopened.
 */

export const AUTOSAVE_DELAY_MS = 1000;
/** Someone who never pauses still gets a save this often. */
export const AUTOSAVE_MAX_WAIT_MS = 10000;
const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 30000;

/** idle: nothing to do · pending: waiting for a typing pause · invalid: e.g. an empty title */
export type AutosaveState = "idle" | "pending" | "saving" | "saved" | "error" | "conflict" | "invalid";

/** Form values are plain text; empty means "". */
export type FormValues = Record<string, string>;

export interface AutosaveSnapshot<T extends FormValues> {
	value: T;
	state: AutosaveState;
	error: string | null;
	/** True while something typed is not on the server yet. */
	dirty: boolean;
	/** True when the value differs from what it was when the form was opened. */
	canRevert: boolean;
}

export interface AutosaveHandlers<T extends FormValues, R> {
	/** Sends the changed fields. `base` holds their last known server values. */
	save: (changes: Partial<T>, base: Partial<T> | undefined) => Promise<R>;
	/** Form values of a saved record. */
	read: (record: R) => T;
	/** Problems by field name. Fields with a problem are held back; the others are saved. */
	validate?: (value: T) => Partial<Record<keyof T, string>>;
	onSaved?: (record: R, changes: Partial<T>, previous: T) => void;
}

interface ApiErrorLike {
	statusCode?: number;
	code?: string;
	message?: string;
	details?: unknown;
}

/** Worth retrying unchanged: offline, timeout, rate limit, or a server failure. */
export function isTemporaryError(err: unknown): boolean {
	const status = (err as ApiErrorLike)?.statusCode;
	return status === 0 || status === 408 || status === 429 || (status !== undefined && status >= 500);
}

const recordTime = (record: unknown): number => {
	const updatedAt = (record as { updatedAt?: string } | null)?.updatedAt;
	return updatedAt ? Date.parse(updatedAt) || 0 : 0;
};

/** The server trims text, so a trailing space alone is not a change worth saving. */
const same = (a: string, b: string) => a === b || a.trim() === b.trim();

export class AutosaveEntry<T extends FormValues = FormValues, R = unknown> {
	private value: T;
	/** Per field: what the user sees as saved (their own text, exactly as last sent or loaded). */
	private saved: T;
	/** Per field: the server's own value, sent as `base`. */
	private server: T;
	/** Values when the form was opened, for Cancel / Undo. */
	private opened: T;
	private seenTime: number;
	private seenRecord: R | null;

	private state: AutosaveState = "idle";
	private error: string | null = null;
	private conflictRecord: R | null = null;
	private overwrite = false;

	private timer: ReturnType<typeof setTimeout> | null = null;
	private dirtySince = 0;
	private retries = 0;
	private running: Promise<boolean> | null = null;
	private disposed = false;

	private listeners = new Set<() => void>();
	private snapshot: AutosaveSnapshot<T>;

	constructor(
		public readonly key: string,
		record: R | null,
		private handlers: AutosaveHandlers<T, R>,
		initial: T
	) {
		this.value = this.saved = this.server = this.opened = initial;
		this.seenRecord = record;
		this.seenTime = recordTime(record);
		this.snapshot = this.buildSnapshot();
	}

	// ----- Reading -----

	getSnapshot = (): AutosaveSnapshot<T> => this.snapshot;

	get attached(): boolean {
		return this.listeners.size > 0;
	}

	get dirty(): boolean {
		return this.dirtyFields().length > 0;
	}

	private dirtyFields(): Array<keyof T> {
		return (Object.keys(this.value) as Array<keyof T>).filter((k) => !same(this.value[k], this.saved[k]));
	}

	private buildSnapshot(): AutosaveSnapshot<T> {
		return {
			value: this.value,
			state: this.state,
			error: this.error,
			dirty: this.dirty,
			canRevert: (Object.keys(this.value) as Array<keyof T>).some((k) => !same(this.value[k], this.opened[k])),
		};
	}

	private notify(): void {
		this.snapshot = this.buildSnapshot();
		this.listeners.forEach((listener) => listener());
		notifyRegistry();
	}

	private setState(state: AutosaveState, error: string | null = null): void {
		this.state = state;
		this.error = error;
		this.notify();
	}

	// ----- Lifecycle -----

	/** For useSyncExternalStore. When the last form using this entry closes, it saves at once. */
	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		if (!this.disposed) entries.set(this.key, this as unknown as AutosaveEntry);
		return () => {
			this.listeners.delete(listener);
			if (this.attached || this.disposed) return;
			void this.flush().then(() => this.releaseIfDone());
		};
	};

	private releaseIfDone(): void {
		// Only an invalid field (an emptied title) is dropped; the last valid text is saved.
		if (this.attached || this.running || (this.dirty && this.state !== "invalid")) return;
		if (entries.get(this.key) === (this as unknown as AutosaveEntry)) entries.delete(this.key);
		notifyRegistry();
	}

	configure(handlers: AutosaveHandlers<T, R>): void {
		this.handlers = handlers;
	}

	/** Forget everything, e.g. after the item was deleted or the user signed out. */
	dispose(): void {
		this.disposed = true;
		this.clearTimer();
		this.value = this.saved;
		if (entries.get(this.key) === (this as unknown as AutosaveEntry)) entries.delete(this.key);
		this.setState("idle");
	}

	// ----- Editing -----

	set(patch: Partial<T>): void {
		this.value = { ...this.value, ...patch };
		if (this.state === "conflict") return this.notify(); // waits for the user's choice
		this.retries = 0;
		if (!this.dirty) {
			this.clearTimer();
			this.dirtySince = 0;
			if (!this.running) this.setState(this.state === "idle" ? "idle" : "saved");
			else this.notify();
			return;
		}
		const now = Date.now();
		if (!this.dirtySince) this.dirtySince = now;
		const delay = Math.min(AUTOSAVE_DELAY_MS, Math.max(0, this.dirtySince + AUTOSAVE_MAX_WAIT_MS - now));
		this.schedule(delay);
		if (this.running) this.notify();
		else this.setState("pending");
	}

	/** Back to the values the form was opened with (saved like any other change). */
	revert(): void {
		this.set(this.opened);
	}

	/**
	 * Newer data arrived from the server (a reload, an accepted AI result, a restored
	 * version). Fields the user is not editing follow it; unsaved typing is kept.
	 */
	adopt(record: R | null): void {
		if (this.disposed || !record || record === this.seenRecord) return;
		const time = recordTime(record);
		if (time && time <= this.seenTime) return; // an older answer that arrived late
		this.merge(record, time, true);
		this.notify();
	}

	private merge(record: R, time: number, external: boolean): void {
		const incoming = this.handlers.read(record);
		const editing = new Set(this.dirtyFields());
		const changed = Object.fromEntries(
			Object.entries(incoming).filter(([k, v]) => !editing.has(k) && !same(v, this.server[k]))
		) as Partial<T>;
		this.server = { ...this.server, ...changed };
		this.value = { ...this.value, ...changed };
		this.saved = { ...this.saved, ...changed };
		if (external) this.opened = { ...this.opened, ...changed };
		this.seenRecord = record;
		this.seenTime = Math.max(this.seenTime, time);
	}

	// ----- Saving -----

	private clearTimer(): void {
		if (this.timer) clearTimeout(this.timer);
		this.timer = null;
	}

	private schedule(delay: number): void {
		this.clearTimer();
		this.timer = setTimeout(() => {
			this.timer = null;
			void this.flush();
		}, delay);
	}

	/** Saves now. Resolves to true when everything typed so far is on the server. */
	flush = (): Promise<boolean> => {
		if (this.disposed) return Promise.resolve(true);
		this.clearTimer();
		if (this.running) {
			// Joins the save in progress, then saves whatever was typed since it started.
			const blocked = () => ["error", "conflict", "invalid"].includes(this.state);
			return this.running.then((done) => done || (this.dirty && !blocked() ? this.flush() : !this.dirty));
		}
		this.running = this.run().finally(() => {
			this.running = null;
			if (!this.attached) this.releaseIfDone();
		});
		return this.running;
	};

	private async run(): Promise<boolean> {
		while (!this.disposed) {
			const fields = this.dirtyFields();
			if (fields.length === 0) {
				this.dirtySince = 0;
				if (this.state !== "idle" && this.state !== "saved") this.setState("saved");
				return true;
			}
			if (this.state === "conflict") return false;

			const problems: Partial<Record<keyof T, string>> = this.handlers.validate?.(this.value) ?? {};
			const sendable = fields.filter((k) => !problems[k]);
			const problem = fields.map((k) => problems[k]).find(Boolean) ?? null;
			if (sendable.length === 0) {
				this.setState("invalid", problem);
				return false;
			}

			const pick = (from: T) => Object.fromEntries(sendable.map((k) => [k, from[k]])) as Partial<T>;
			const sent = pick(this.value);
			const previous = this.saved;
			const base = this.overwrite ? undefined : pick(this.server);
			this.setState("saving");
			try {
				const record = await this.handlers.save(sent, base);
				if (this.disposed) return true;
				this.retries = 0;
				this.overwrite = false;
				this.dirtySince = 0;
				const result = this.handlers.read(record);
				this.saved = { ...this.saved, ...sent };
				this.server = { ...this.server, ...Object.fromEntries(sendable.map((k) => [k, result[k]])) };
				this.merge(record, recordTime(record), false);
				this.handlers.onSaved?.(record, sent, previous);
			} catch (err) {
				if (this.disposed) return true;
				this.handleFailure(err as ApiErrorLike);
				return false;
			}

			// Typed during the save: the running timer covers it, unless a flush asked for it now.
			if (this.dirty && this.timer) {
				this.setState("pending");
				return false;
			}
		}
		return true;
	}

	private handleFailure(err: ApiErrorLike): void {
		if (err?.code === "EDIT_CONFLICT") {
			this.clearTimer();
			this.conflictRecord = ((err.details as { current?: R } | undefined)?.current ?? null) as R | null;
			this.setState("conflict", "This was changed in another tab or by someone else.");
			return;
		}
		if (isTemporaryError(err)) {
			const delay = Math.min(RETRY_BASE_MS * 2 ** this.retries, RETRY_MAX_MS);
			this.retries++;
			this.schedule(delay);
			this.setState("error", err.statusCode === 0 ? "No connection. Your text is kept and will be saved automatically." : (err.message ?? null));
			return;
		}
		if (err?.statusCode === 404 && !this.attached) return this.dispose(); // deleted meanwhile
		this.setState("error", err?.message ?? "Could not save.");
	}

	/** After a conflict: keep the text on this screen, or take the other version. */
	async resolveConflict(keep: "mine" | "theirs"): Promise<void> {
		if (this.state !== "conflict") return;
		const record = this.conflictRecord;
		this.conflictRecord = null;
		if (keep === "mine") {
			this.overwrite = true;
			this.state = "pending";
			await this.flush();
			return;
		}
		if (record) {
			const previous = this.saved;
			const incoming = this.handlers.read(record);
			this.value = this.saved = this.server = this.opened = incoming;
			this.seenRecord = record;
			this.seenTime = Math.max(this.seenTime, recordTime(record));
			this.handlers.onSaved?.(record, incoming, previous);
		}
		this.setState("idle");
	}
}

// ----- All open entries -----

const entries = new Map<string, AutosaveEntry>();
const registryListeners = new Set<() => void>();
let registrySnapshot = { unsaved: 0, strandedError: null as string | null };

function notifyRegistry(): void {
	const all = [...entries.values()];
	const unsaved = all.filter((e) => e.dirty).length;
	const stranded = all.find((e) => !e.attached && e.dirty && ["error", "conflict"].includes(e.getSnapshot().state));
	const strandedError = stranded ? (stranded.getSnapshot().error ?? "Could not save.") : null;
	if (unsaved === registrySnapshot.unsaved && strandedError === registrySnapshot.strandedError) return;
	registrySnapshot = { unsaved, strandedError };
	registryListeners.forEach((listener) => listener());
}

/** The entry for a key: the existing one (with any unsaved text), or a new one. */
export function openAutosave<T extends FormValues, R>(
	key: string,
	record: R | null,
	handlers: AutosaveHandlers<T, R>,
	empty: T
): AutosaveEntry<T, R> {
	const existing = entries.get(key) as unknown as AutosaveEntry<T, R> | undefined;
	if (existing && (existing.attached || existing.dirty)) return existing;
	const entry = new AutosaveEntry<T, R>(key, record, handlers, record ? handlers.read(record) : empty);
	entries.set(key, entry as unknown as AutosaveEntry);
	return entry;
}

/** Saves everything now. False if something could not be saved (it is kept and retried). */
export async function flushAutosaves(): Promise<boolean> {
	const results = await Promise.all([...entries.values()].map((entry) => entry.flush()));
	return results.every(Boolean);
}

/** Drops entries without saving. With a key prefix, only the matching ones. */
export function discardAutosaves(prefix = ""): void {
	for (const [key, entry] of [...entries]) if (key.startsWith(prefix)) entry.dispose();
}

export function hasUnsavedChanges(): boolean {
	return [...entries.values()].some((entry) => entry.dirty);
}

export const autosaveRegistry = {
	subscribe(listener: () => void): () => void {
		registryListeners.add(listener);
		return () => registryListeners.delete(listener);
	},
	/** `strandedError`: a save that failed for a form that is no longer on screen. */
	getSnapshot: () => registrySnapshot,
};

if (typeof window !== "undefined") {
	window.addEventListener("online", () => void flushAutosaves());
	// Switching tab or app, or closing: save without waiting for the typing pause.
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") void flushAutosaves();
	});
	window.addEventListener("beforeunload", (event) => {
		if (!hasUnsavedChanges()) return;
		void flushAutosaves();
		event.preventDefault();
	});
}
