/**
 * Scripta — Unfinished text that has nothing on the server to autosave into yet: a new
 * character, scene or movie before it is added, and edits to an AI suggestion before it is
 * accepted. Kept for this browser tab, so navigating or reloading does not lose it.
 */
import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "scripta:draft:";
const OWNER_KEY = "scripta:draft-owner";
/** Parsed values, so repeated reads return the same object. */
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function readDraft<T>(key: string): T | null {
	if (typeof window === "undefined") return null;
	if (!cache.has(key)) {
		let value: unknown = null;
		try {
			value = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "null");
		} catch {
			// Unreadable or unavailable: treat as no draft.
		}
		cache.set(key, value);
	}
	return cache.get(key) as T | null;
}

export function writeDraft(key: string, value: unknown | null): void {
	if (typeof window === "undefined") return;
	cache.set(key, value);
	try {
		if (value === null) sessionStorage.removeItem(PREFIX + key);
		else sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
	} catch {
		// Storage full or unavailable: kept in memory until the page is reloaded.
	}
	changed();
}

/** Drafts belong to one account: if someone else signs in to this tab, the old ones are removed. */
export function claimDrafts(userId: string): void {
	if (typeof window === "undefined") return;
	try {
		const owner = sessionStorage.getItem(OWNER_KEY);
		if (owner && owner !== userId) clearDrafts();
		sessionStorage.setItem(OWNER_KEY, userId);
	} catch {
		// Storage unavailable: nothing is remembered anyway.
	}
}

/** Removes every draft (on sign-out, so the next user of this tab cannot see them). */
export function clearDrafts(): void {
	if (typeof window === "undefined") return;
	cache.clear();
	try {
		for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
	} catch {
		// Ignore
	}
	changed();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

/** Like useState, but remembered as a draft. Setting null clears it. */
export function useDraft<T>(key: string): [T | null, (value: T | null) => void] {
	const value = useSyncExternalStore(subscribe, () => readDraft<T>(key), () => null);
	const update = useCallback((next: T | null) => writeDraft(key, next), [key]);
	return [value, update];
}
