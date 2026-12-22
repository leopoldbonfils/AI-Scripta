"use client";

import { createContext, useContext, useEffect } from "react";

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
