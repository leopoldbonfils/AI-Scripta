"use client";

import { useCallback, useEffect, useState } from "react";
import { FiZap } from "react-icons/fi";
import { Story } from "../../types/story";
import { StoryProposal } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { storyService } from "../../services/storyService";
import { filledChanged, useAutosave } from "../../hooks/useAutosave";
import { useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";
import { SaveStatus } from "../ui/SaveStatus";
import { StepContext } from "../movie/MovieWorkspace";
import { AutoTextarea } from "../ui/AutoTextarea";

type StoryForm = {
	logline: string;
	synopsis: string;
	beginning: string;
	middle: string;
	ending: string;
	theme: string;
	setting: string;
};

const FIELDS: Array<{ key: keyof StoryForm; label: string; rows: number; hint?: string }> = [
	{ key: "logline", label: "Logline", rows: 2, hint: "One sentence: who wants what, and what stands in the way." },
	{ key: "synopsis", label: "Synopsis", rows: 6, hint: "The whole story from start to finish." },
	{ key: "beginning", label: "Beginning", rows: 3 },
	{ key: "middle", label: "Middle", rows: 3 },
	{ key: "ending", label: "Ending", rows: 3 },
	{ key: "theme", label: "Main theme", rows: 2 },
	{ key: "setting", label: "Setting", rows: 2, hint: "Where and when the story takes place." },
];

function readStory(s: Story | null): StoryForm {
	return {
		logline: s?.logline || "",
		synopsis: s?.synopsis || "",
		beginning: s?.beginning || "",
		middle: s?.middle || "",
		ending: s?.ending || "",
		theme: s?.theme || "",
		setting: s?.setting || "",
	};
}

/** Maps the AI story fields onto the story form. */
function proposalToForm(p: StoryProposal): StoryForm {
	return {
		logline: p.logline,
		synopsis: p.fullSynopsis || p.shortSynopsis,
		beginning: p.beginning,
		middle: p.middle,
		ending: p.ending,
		theme: p.centralTheme,
		setting: p.setting,
	};
}

export function StoryStep({ movie, reload, patchMovie }: StepContext) {
	const autosave = useAutosave<StoryForm, Story>(
		`${movie.id}:story`,
		movie.story ?? null,
		{
			read: readStory,
			save: (changes, base) =>
				storyService.upsertStory(movie.id, {
					...changes,
					...(changes.synopsis !== undefined ? { fullStory: changes.synopsis } : {}),
					base,
				}),
			onSaved: (story, changes, previous) => {
				patchMovie((m) => ({ ...m, story }));
				// Filling or emptying these marks a step as done or not done.
				if (filledChanged(changes, previous, ["logline", "synopsis"])) void reload();
			},
		},
		readStory(null)
	);
	const form = autosave.value;
	const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

	const generate = useCallback(() => aiService.generateStory(movie.id), [movie.id]);
	const proposal = useProposal<StoryProposal>({
		generate,
		onApplied: async () => {
			setMessage({ type: "success", text: "Story accepted and saved. Next, create your characters." });
			await reload();
		},
	});

	useEffect(() => {
		aiService
			.listPending(movie.id)
			.then((items) => {
				const pending = items.find((p) => p.generationType === "STORY_DEVELOPMENT");
				if (pending && !proposal.proposalId) proposal.load(pending.id, pending.parsedOutput as StoryProposal);
			})
			.catch(() => undefined);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [movie.id]);

	const draft = proposal.draft ? proposalToForm(proposal.draft) : null;
	const updateDraft = (key: keyof StoryForm, value: string) => {
		if (!proposal.draft) return;
		const map: Record<keyof StoryForm, keyof StoryProposal> = {
			logline: "logline",
			synopsis: "fullSynopsis",
			beginning: "beginning",
			middle: "middle",
			ending: "ending",
			theme: "centralTheme",
			setting: "setting",
		};
		proposal.setDraft({ ...proposal.draft, [map[key]]: value });
	};

	const hasStory = !!movie.workflow?.story;

	return (
		<div className="ff-stack">
			{message && (
				<Notice type={message.type} onDismiss={() => setMessage(null)}>
					{message.text}
				</Notice>
			)}
			{proposal.error && (
				<Notice type="error" onDismiss={() => proposal.setError(null)}>
					{proposal.error}
				</Notice>
			)}
			{!movie.workflow?.idea && (
				<Notice type="info">Tip: accept an idea in Step 1 first. The story will build on it.</Notice>
			)}

			<div className="ws-toolbar ws-toolbar-sticky">
				<button type="button" className="ff-btn ff-btn-primary" onClick={proposal.generate} disabled={proposal.isBusy}>
					<FiZap /> {hasStory ? "Generate a new story with AI" : "Generate story with AI"}
				</button>
				<button type="button" className="ff-btn ff-btn-secondary" onClick={() => void autosave.flush()} disabled={!autosave.dirty || autosave.state === "saving"}>
					{autosave.state === "saving" && <span className="ff-spinner" />}
					Save story
				</button>
				{autosave.canRevert && (
					<button type="button" className="ff-btn ff-btn-ghost" onClick={() => autosave.revert()}>
						Undo changes
					</button>
				)}
				<SaveStatus autosave={autosave} />
			</div>

			{proposal.status === "generating" && <AIWorking label="Writing your story…" />}

			{draft && proposal.status !== "generating" && (
				<AIReviewPanel
					title="Story"
					status={proposal.status}
					acceptLabel="Accept story"
					onAccept={() => proposal.accept(proposal.draft)}
					onReject={proposal.reject}
					onRegenerate={proposal.generate}
				>
					{FIELDS.map((f) => (
						<label key={f.key} className="ff-field">
							<span className="ff-label">{f.label}</span>
							<textarea className="ff-textarea" rows={f.rows} value={draft[f.key]} onChange={(e) => updateDraft(f.key, e.target.value)} />
						</label>
					))}
				</AIReviewPanel>
			)}

			<article className="ws-doc ws-doc-story" aria-label={hasStory ? "Your story" : "Write your story"}>
				<div className="ff-row-between" style={{ marginBottom: 4 }}>
					<h3 className="ws-doc-title">{hasStory ? "Your story" : "Write your story"}</h3>
					{hasStory && <span className="ff-badge ff-badge-done">Saved</span>}
				</div>
				{FIELDS.map((f) => (
					<section key={f.key} className="ws-doc-section">
						<label className="ws-doc-label" htmlFor={`story-${f.key}`}>
							{f.label}
						</label>
						{f.hint && <span className="ff-hint">{f.hint}</span>}
						<AutoTextarea
							id={`story-${f.key}`}
							className="ws-doc-input"
							minRows={f.rows}
							value={form[f.key]}
							onChange={(e) => autosave.set({ [f.key]: e.target.value })}
							placeholder={`Write the ${f.label.toLowerCase()}…`}
						/>
					</section>
				))}
			</article>

			<ConfirmDialog
				isOpen={!!proposal.confirmation}
				title="Replace your current story?"
				confirmLabel="Replace story"
				busy={proposal.status === "applying"}
				onConfirm={proposal.confirmAccept}
				onCancel={proposal.cancelConfirmation}
			>
				{proposal.confirmation?.message} Your characters, outline and screenplay are not changed.
			</ConfirmDialog>
		</div>
	);
}
