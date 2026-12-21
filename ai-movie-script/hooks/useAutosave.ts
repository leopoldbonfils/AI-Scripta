"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AutosaveHandlers, FormValues, openAutosave } from "../lib/autosave";

/**
 * Connects a form to the autosave engine. The entry holds the form's value, so typing
 * survives re-renders, reloads of the movie, and leaving and reopening the page.
 *
 * @param key    Identifies what is edited, e.g. `character:${id}`.
 * @param record The saved record (null when it does not exist yet).
 * @param empty  Form values when there is no record.
 */
export function useAutosave<T extends FormValues, R>(
	key: string,
	record: R | null,
	handlers: AutosaveHandlers<T, R>,
	empty: T
) {
	const entry = openAutosave(key, record, handlers, empty);
	const snapshot = useSyncExternalStore(entry.subscribe, entry.getSnapshot, entry.getSnapshot);

	useEffect(() => {
		entry.configure(handlers);
	});
	useEffect(() => {
		entry.adopt(record);
	}, [entry, record]);

	return {
		...snapshot,
		set: (patch: Partial<T>) => entry.set(patch),
		revert: () => entry.revert(),
		flush: entry.flush,
		resolveConflict: (keep: "mine" | "theirs") => void entry.resolveConflict(keep),
	};
}

export type Autosave = Pick<ReturnType<typeof useAutosave>, "state" | "error" | "flush" | "resolveConflict">;

/** Builds a validator from simple rules, matching the limits the server enforces. */
export function textRules<T extends FormValues>(rules: Partial<Record<keyof T, { label: string; required?: boolean; max?: number }>>) {
	return (value: T): Partial<Record<keyof T, string>> => {
		const problems: Partial<Record<keyof T, string>> = {};
		for (const key of Object.keys(rules) as Array<keyof T>) {
			const rule = rules[key]!;
			const length = value[key].trim().length;
			if (rule.required && length === 0) problems[key] = `${rule.label} cannot be empty.`;
			else if (rule.max && length > rule.max) problems[key] = `${rule.label} is too long (${length} of ${rule.max} characters).`;
		}
		return problems;
	};
}

/** True when one of the fields went from empty to filled, or back. */
export function filledChanged<T extends FormValues>(changes: Partial<T>, previous: T, fields: Array<keyof T>): boolean {
	return fields.some((k) => changes[k] !== undefined && !!changes[k]!.trim() !== !!previous[k].trim());
}
