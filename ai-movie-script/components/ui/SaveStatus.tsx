"use client";

import { Autosave } from "../../hooks/useAutosave";

/** Small autosave indicator: Saving… / Saved / Save failed, plus the choice after a conflict. */
export function SaveStatus({ autosave }: { autosave: Autosave }) {
	const { state, error, flush, resolveConflict } = autosave;

	if (state === "conflict") {
		return (
			<span className="ff-row ff-small ff-save-problem" role="alert" style={{ gap: 6 }}>
				{error}
				<button type="button" className="ff-btn ff-btn-secondary ff-btn-sm" onClick={() => resolveConflict("mine")}>
					Keep my text
				</button>
				<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => resolveConflict("theirs")}>
					Use the other version
				</button>
			</span>
		);
	}
	if (state === "error" || state === "invalid") {
		return (
			<span className="ff-row ff-small ff-save-problem" role="status" style={{ gap: 6 }}>
				{state === "error" ? "Save failed." : "Not saved."} {error}
				{state === "error" && (
					<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => void flush()}>
						Retry
					</button>
				)}
			</span>
		);
	}
	return (
		<span className="ff-small ff-muted" role="status">
			{state === "pending" || state === "saving" ? "Saving…" : state === "saved" ? "Saved" : ""}
		</span>
	);
}
