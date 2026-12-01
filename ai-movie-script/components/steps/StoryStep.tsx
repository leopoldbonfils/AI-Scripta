"use client";

import { useCallback, useEffect, useState } from "react";
import { FiZap } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { StoryProposal } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { storyService } from "../../services/storyService";
import { errorMessage, useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";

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

function fromMovie(movie: Movie): StoryForm {
	const s = movie.story;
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

export function StoryStep({ movie, reload }: { movie: Movie; reload: () => Promise<void> }) {
	const [form, setForm] = useState<StoryForm>(() => fromMovie(movie));
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
	const saved = fromMovie(movie);
	const dirty = (Object.keys(form) as Array<keyof StoryForm>).some((k) => form[k] !== saved[k]);

	// When the saved story changes (after save or accepting AI), show the saved version.
	const [syncedAt, setSyncedAt] = useState(movie.story?.updatedAt);
	if (movie.story?.updatedAt !== syncedAt) {
		setSyncedAt(movie.story?.updatedAt);
		setForm(fromMovie(movie));
	}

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

	const save = async () => {
		setSaving(true);
		setMessage(null);
		try {
			await storyService.upsertStory(movie.id, { ...form, fullStory: form.synopsis });
			await reload();
			setMessage({ type: "success", text: "Story saved." });
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setSaving(false);
		}
	};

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

			<div className="ff-row">
				<button type="button" className="ff-btn ff-btn-primary" onClick={proposal.generate} disabled={proposal.isBusy}>
					<FiZap /> {hasStory ? "Generate a new story with AI" : "Generate story with AI"}
				</button>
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

			<div className="ff-card ff-stack">
				<div className="ff-row-between">
					<h3 className="ff-h3">{hasStory ? "Your story" : "Write your story"}</h3>
					{hasStory && <span className="ff-badge ff-badge-done">Saved</span>}
				</div>
				{FIELDS.map((f) => (
					<label key={f.key} className="ff-field">
						<span className="ff-label">{f.label}</span>
						<textarea className="ff-textarea" rows={f.rows} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
						{f.hint && <span className="ff-hint">{f.hint}</span>}
					</label>
				))}
				<div className="ff-row">
					<button type="button" className="ff-btn ff-btn-primary" onClick={save} disabled={!dirty || saving}>
						{saving && <span className="ff-spinner" />}
						Save story
					</button>
					{dirty && (
						<button type="button" className="ff-btn ff-btn-ghost" onClick={() => setForm(saved)}>
							Undo changes
						</button>
					)}
				</div>
			</div>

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
