"use client";

import { createContext, useContext, useEffect, useRef } from "react";

/** What the writer is looking at right now, so Scripta AI can answer about it. */
export interface AssistantFocus {
	/** The scene open in the screenplay editor. */
	sceneId?: string;
}

export const AssistantFocusContext = createContext<(focus: AssistantFocus) => void>(() => undefined);

/** Tells the AI panel which scene is open (cleared when the editor closes). */
export function useAssistantFocus(sceneId: string | undefined) {
	const setFocus = useContext(AssistantFocusContext);
	useEffect(() => {
		setFocus({ sceneId });
		return () => setFocus({});
	}, [setFocus, sceneId]);
}

/**
 * Lets the writer take a Scripta AI answer into the open editor. The editor only receives the
 * text for review: nothing changes until the writer applies it there.
 */
export interface AssistantApplyTarget {
	/** Button text on chat answers, e.g. "Use in my idea". */
	label: string;
	receive: (text: string) => void;
}

export const AssistantApplyContext = createContext<(target: AssistantApplyTarget | null) => void>(() => undefined);

/** Offers "Use in …" on chat answers while this editor is open. */
export function useAssistantApply(label: string, receive: (text: string) => void) {
	const setTarget = useContext(AssistantApplyContext);
	const latest = useRef(receive);
	useEffect(() => {
		latest.current = receive;
	});
	useEffect(() => {
		setTarget({ label, receive: (text) => latest.current(text) });
		return () => setTarget(null);
	}, [setTarget, label]);
}
