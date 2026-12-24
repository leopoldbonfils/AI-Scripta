"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FiZap } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { IdeaProposal } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { movieService } from "../../services/movieService";
import { textRules, useAutosave } from "../../hooks/useAutosave";
import { AutoTextarea } from "../ui/AutoTextarea";
import { useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";
import { SaveStatus } from "../ui/SaveStatus";
import { StepContext } from "../movie/MovieWorkspace";
import { DEFAULT_WRITING_LANGUAGE, GENRES, TONES, WRITING_LANGUAGES } from "../../lib/workflowOptions";

type IdeaForm = { title: string; originalIdea: string; genre: string; tone: string; language: string };

const IDEA_MAX = 4000;
const validateIdea = textRules<IdeaForm>({ title: { label: "The title", required: true, max: 255 } });

interface IdeaStepProps extends StepContext {
	/** Start AI development right away (used after "Create & develop with AI"). */
	autoDevelop?: boolean;
}

export function IdeaStep({ movie, reload, patchMovie, autoDevelop }: IdeaStepProps) {
	const autosave = useAutosave<IdeaForm, Movie>(
		`${movie.id}:idea`,
		movie,
		{
			read: (m) => ({
				title: m.title,
				originalIdea: m.originalIdea || "",
				genre: m.genre || "",
				tone: m.tone || "",
				language: m.language || DEFAULT_WRITING_LANGUAGE,
			}),
			save: ({ title, ...changes }, base) =>
				movieService.updateMovie(movie.id, { ...changes, ...(title !== undefined ? { title: title.trim() } : {}), base }),
			validate: validateIdea,
			onSaved: ({ title, originalIdea, genre, tone, language, updatedAt }) =>
				patchMovie((m) => ({ ...m, title, originalIdea, genre, tone, language, updatedAt })),
		},
		{ title: "", originalIdea: "", genre: "", tone: "", language: DEFAULT_WRITING_LANGUAGE }
	);
	const form = autosave.value;
	const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

	const generate = useCallback(
		() =>
			aiService.generateIdea(movie.id, {
				idea: form.originalIdea.trim(),
				genre: form.genre || undefined,
				tone: form.tone || undefined,
				language: form.language || undefined,
			}),
		[movie.id, form]
	);

	const proposal = useProposal<IdeaProposal>({
		generate,
		onApplied: async () => {
			setMessage({ type: "success", text: "Idea accepted. Next, develop the full story." });
			await reload();
		},
	});

	// Restore an idea suggestion that was generated earlier but not reviewed yet.
	useEffect(() => {
		let cancelled = false;
		aiService
			.listPending(movie.id)
			.then((items) => {
				const pending = items.find((p) => p.generationType === "IDEA_DEVELOPMENT");
				if (!cancelled && pending && !proposal.proposalId) proposal.load(pending.id, pending.parsedOutput as IdeaProposal);
			})
			.catch(() => undefined);
		return () => {
			cancelled = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [movie.id]);

	const autoStarted = useRef(false);
	useEffect(() => {
		if (autoDevelop && !autoStarted.current && form.originalIdea.trim().length >= 3 && !movie.workflow?.idea) {
			autoStarted.current = true;
			void proposal.generate();
		}
	}, [autoDevelop, form.originalIdea, movie.workflow?.idea, proposal]);

	const draft = proposal.draft;
	const update = (patch: Partial<IdeaProposal>) => draft && proposal.setDraft({ ...draft, ...patch });
	const canDevelop = form.originalIdea.trim().length >= 3;
	// The writer's own title is kept. Only an untitled movie takes the AI's first title idea.
	const ownTitle = form.title.trim();
	const untitled = !ownTitle || /^untitled movie$/i.test(ownTitle);
	const keptTitle = untitled ? draft?.titles?.[0]?.trim() || ownTitle || movie.title : ownTitle;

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

			<div className="ws-doc ff-stack">
				<input
					className="ws-doc-heading ws-doc-heading-input"
					value={form.title}
					maxLength={255}
					onChange={(e) => autosave.set({ title: e.target.value })}
					placeholder="Untitled movie"
					aria-label="Movie title"
				/>
				<div className="ws-doc-meta">
					<label>
						<span className="ff-sr-only">Genre</span>
						<select className="ws-inline-select" value={form.genre} onChange={(e) => autosave.set({ genre: e.target.value })}>
							<option value="">Genre</option>
							{[...new Set([...GENRES, ...(form.genre ? [form.genre] : [])])].map((g) => (
								<option key={g}>{g}</option>
							))}
						</select>
					</label>
					<span aria-hidden>·</span>
					<label>
						<span className="ff-sr-only">Tone or feeling</span>
						<select className="ws-inline-select" value={form.tone} onChange={(e) => autosave.set({ tone: e.target.value })}>
							<option value="">Tone</option>
							{[...new Set([...TONES, ...(form.tone ? [form.tone] : [])])].map((t) => (
								<option key={t}>{t}</option>
							))}
						</select>
					</label>
					<span aria-hidden>·</span>
					<label title="Scripta AI writes every stage and answers in the chat in this language">
						<span className="ff-sr-only">Writing language</span>
						<select className="ws-inline-select" value={form.language} onChange={(e) => autosave.set({ language: e.target.value })}>
							{[...WRITING_LANGUAGES, ...(WRITING_LANGUAGES.some((l) => l.value === form.language) ? [] : [{ value: form.language, label: form.language }])].map((l) => (
								<option key={l.value} value={l.value}>
									{l.label}
								</option>
							))}
						</select>
					</label>
				</div>
				<label className="ff-field">
					<span className="ff-sr-only">Your idea</span>
					<AutoTextarea
						className="ws-writing"
						minRows={8}
						maxLength={IDEA_MAX}
						value={form.originalIdea}
						onChange={(e) => autosave.set({ originalIdea: e.target.value })}
						placeholder="Describe your idea in a few sentences. Example: A radio operator hears her missing brother's voice on an emergency channel."
					/>
					<span className="ws-field-foot">
						<span className="ff-hint">A sentence or two is enough. The AI will develop it with you.</span>
						<span className="ff-hint">
							{form.originalIdea.length}/{IDEA_MAX}
						</span>
					</span>
				</label>
				<div className="ws-toolbar">
					<button
						type="button"
						className="ff-btn ff-btn-primary"
						onClick={() => proposal.generate()}
						disabled={!canDevelop || proposal.isBusy}
					>
						<FiZap /> {movie.workflow?.idea ? "Develop again with AI" : "Develop my idea with AI"}
					</button>
					<button type="button" className="ff-btn ff-btn-secondary" onClick={() => void autosave.flush()} disabled={!autosave.dirty || autosave.state === "saving"}>
						{autosave.state === "saving" && <span className="ff-spinner" />}
						Save
					</button>
					<SaveStatus autosave={autosave} />
				</div>
			</div>

			{proposal.status === "generating" && <AIWorking label="Developing your idea…" />}

			{draft && proposal.status !== "generating" && (
				<AIReviewPanel
					title="Developed idea"
					status={proposal.status}
					acceptLabel="Accept idea"
					onAccept={() =>
						proposal.accept({
							selectedTitle: keptTitle,
							logline: draft.logline,
							coreConcept: draft.coreConcept,
							storylineDirection: draft.storylineDirection,
						})
					}
					onReject={proposal.reject}
					onRegenerate={proposal.generate}
				>
					{untitled && keptTitle && (
						<p className="ws-idea-title">
							Title: <strong>{keptTitle}</strong>
						</p>
					)}
					<label className="ff-field">
						<span className="ws-doc-label">In one sentence</span>
						<AutoTextarea className="ws-doc-input" minRows={1} value={draft.logline} onChange={(e) => update({ logline: e.target.value })} />
					</label>
					<label className="ff-field">
						<span className="ws-doc-label">The concept</span>
						<AutoTextarea className="ws-doc-input" minRows={2} value={draft.coreConcept} onChange={(e) => update({ coreConcept: e.target.value })} />
					</label>
					<details className="ws-idea-more">
						<summary>Where the story goes</summary>
						<AutoTextarea
							className="ws-doc-input"
							minRows={2}
							value={draft.storylineDirection}
							onChange={(e) => update({ storylineDirection: e.target.value })}
							aria-label="Where the story goes"
						/>
					</details>
				</AIReviewPanel>
			)}

			{movie.workflow?.idea && !draft && (
				<div className="ff-card ff-stack" style={{ gap: 8 }}>
					<div className="ff-row">
						<span className="ff-badge ff-badge-done">Accepted</span>
						<h3 className="ff-h3">{movie.title}</h3>
					</div>
					{movie.story?.logline && (
						<p style={{ margin: 0 }}>
							<strong>Logline:</strong> {movie.story.logline}
						</p>
					)}
					{movie.description && <p style={{ margin: 0, whiteSpace: "pre-wrap", color: "#334155" }}>{movie.description}</p>}
				</div>
			)}

			<ConfirmDialog
				isOpen={!!proposal.confirmation}
				title="Replace your accepted idea?"
				confirmLabel="Replace idea"
				busy={proposal.status === "applying"}
				onConfirm={proposal.confirmAccept}
				onCancel={proposal.cancelConfirmation}
			>
				{proposal.confirmation?.message} The logline and concept will be replaced. Your story, characters,
				outline and screenplay are not changed.
			</ConfirmDialog>
		</div>
	);
}
