"use client";

/**
 * useProposal — the single review pattern used for every AI result.
 *
 *   generate()  -> the AI result is shown as an editable preview; nothing is saved yet
 *   accept()    -> saves the (edited) preview. If it would replace existing work, the
 *                  server answers 409 CONFIRM_*, and `confirmation` asks the user first.
 *   reject()    -> discards the preview
 *   regenerate  -> generate() again (the server marks the old preview as superseded)
 */
import { useCallback, useState } from "react";
import { aiService } from "../services/aiService";
import { ApiClientError } from "../lib/api";
import { flushAutosaves } from "../lib/autosave";
import { readDraft, writeDraft } from "../lib/drafts";
import { AIGeneration, ApplyGenerationResult } from "../types/ai";

export type ProposalStatus = "idle" | "generating" | "applying" | "rejecting";

export interface PendingConfirmation {
	message: string;
	code: string;
	editedOutput?: unknown;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
	if (err instanceof ApiClientError) {
		if (err.statusCode === 429) return err.message || "Too many requests. Please wait a moment and try again.";
		if (err.statusCode === 0) return "Cannot reach the Scripta server. Check your connection and try again.";
		return err.message || fallback;
	}
	return err instanceof Error ? err.message : fallback;
}

/**
 * AI requests read the saved movie, and accepting backs up the saved text first, so what the
 * user has just typed must be on the server before either.
 */
async function saveTypedText(): Promise<void> {
	if (!(await flushAutosaves())) {
		throw new Error("Your latest changes are not saved yet. Fix the problem shown next to them, then try again.");
	}
}

/** The user's edits to a suggestion, kept until it is accepted or rejected. */
const draftKey = (proposalId: string) => `proposal:${proposalId}`;

export function useProposal<T>(options: {
	generate: () => Promise<AIGeneration<T>>;
	onApplied?: (result: ApplyGenerationResult) => void | Promise<void>;
	initial?: { id: string; parsedOutput: T } | null;
}) {
	const [proposalId, setProposalId] = useState<string | null>(options.initial?.id ?? null);
	const [draft, setDraftState] = useState<T | null>(options.initial?.parsedOutput ?? null);
	const [original, setOriginal] = useState<T | null>(options.initial?.parsedOutput ?? null);
	const [status, setStatus] = useState<ProposalStatus>("idle");
	const [error, setError] = useState<string | null>(null);
	const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);

	const { generate: runGenerate, onApplied } = options;

	const load = useCallback((id: string, output: T) => {
		setProposalId(id);
		setDraftState(readDraft<T>(draftKey(id)) ?? structuredClone(output));
		setOriginal(output);
	}, []);

	const setDraft = useCallback(
		(next: T) => {
			setDraftState(next);
			if (proposalId) writeDraft(draftKey(proposalId), next);
		},
		[proposalId]
	);

	const generate = useCallback(async () => {
		setStatus("generating");
		setError(null);
		try {
			await saveTypedText();
			const gen = await runGenerate();
			load(gen.id, gen.parsedOutput as T);
		} catch (err) {
			setError(errorMessage(err, "The AI could not complete this request. Please try again."));
		} finally {
			setStatus("idle");
		}
	}, [runGenerate, load]);

	const clear = useCallback(() => {
		setProposalId(null);
		setDraftState(null);
		setOriginal(null);
		setConfirmation(null);
	}, []);

	const accept = useCallback(
		async (editedOutput?: unknown, confirmOverwrite = false) => {
			if (!proposalId) return null;
			setStatus("applying");
			setError(null);
			try {
				await saveTypedText();
				const result = await aiService.applyGeneration(proposalId, { editedOutput, confirmOverwrite });
				writeDraft(draftKey(proposalId), null);
				clear();
				await onApplied?.(result);
				return result;
			} catch (err) {
				if (err instanceof ApiClientError && err.statusCode === 409 && err.code?.startsWith("CONFIRM_")) {
					setConfirmation({ message: err.message, code: err.code, editedOutput });
				} else {
					setError(errorMessage(err));
				}
				return null;
			} finally {
				setStatus("idle");
			}
		},
		[proposalId, clear, onApplied]
	);

	const confirmAccept = useCallback(async () => {
		if (!confirmation) return null;
		const edited = confirmation.editedOutput;
		setConfirmation(null);
		return accept(edited, true);
	}, [confirmation, accept]);

	const reject = useCallback(async () => {
		if (!proposalId) return;
		setStatus("rejecting");
		setError(null);
		try {
			await aiService.rejectGeneration(proposalId);
			writeDraft(draftKey(proposalId), null);
			clear();
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setStatus("idle");
		}
	}, [proposalId, clear]);

	return {
		proposalId,
		draft,
		original,
		setDraft,
		load,
		clear,
		status,
		isBusy: status !== "idle",
		error,
		setError,
		confirmation,
		cancelConfirmation: () => setConfirmation(null),
		generate,
		accept,
		confirmAccept,
		reject,
	};
}
