"use client";

import { useCallback, useState } from "react";
import { FiPlus } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { movieService } from "../../services/movieService";
import { useAutosave } from "../../hooks/useAutosave";
import { AutoTextarea } from "../ui/AutoTextarea";
import { AIReviewPanel } from "../ai/AIReviewPanel";
import { Notice } from "../ui/Notice";
import { SaveStatus } from "../ui/SaveStatus";
import { StepContext } from "../movie/MovieWorkspace";
import { useAssistantApply } from "../movie/WorkspaceContext";
import { IDEA_PAGE_BREAK, joinIdeaPages, splitIdeaPages } from "../../lib/ideaPages";
import { DEFAULT_WRITING_LANGUAGE, GENRES, TONES, WRITING_LANGUAGES } from "../../lib/workflowOptions";

type IdeaForm = { originalIdea: string; genre: string; tone: string; language: string };

/** The server's limit for the idea, kept as an input limit (no counter is shown). */
const IDEA_MAX = 4000;
/**
 * Idea stage: genre, tone, language and idea are saved automatically as they type. AI help
 * comes from the Scripta AI chat; a chat answer reaches the idea only after the writer reviews
 * it here and chooses to use it.
 */
export function IdeaStep({ movie, patchMovie }: StepContext) {
	const autosave = useAutosave<IdeaForm, Movie>(
		`${movie.id}:idea`,
		movie,
		{
			read: (m) => ({
				originalIdea: m.originalIdea || "",
				genre: m.genre || "",
				tone: m.tone || "",
				language: m.language || DEFAULT_WRITING_LANGUAGE,
			}),
			save: (changes, base) => movieService.updateMovie(movie.id, { ...changes, base }),
			onSaved: ({ originalIdea, genre, tone, language, updatedAt }) =>
				patchMovie((m) => ({ ...m, originalIdea, genre, tone, language, updatedAt })),
		},
		{ originalIdea: "", genre: "", tone: "", language: DEFAULT_WRITING_LANGUAGE }
	);
	const form = autosave.value;
	const [selectedPage, setSelectedPage] = useState({ movieId: movie.id, index: 0 });
	const pages = splitIdeaPages(form.originalIdea);
	const activePage = Math.min(selectedPage.movieId === movie.id ? selectedPage.index : 0, pages.length - 1);
	const activeContent = pages[activePage] ?? "";
	const totalCharacters = pages.reduce((total, page) => total + page.length, 0);
	const activePageMaxLength = Math.max(0, IDEA_MAX - totalCharacters + activeContent.length);

	// A chat answer the writer chose to use: shown here for review (and editing) before anything changes.
	const [suggestion, setSuggestion] = useState<string | null>(null);
	// The idea as it was before the last applied suggestion, so it can be undone.
	const [previous, setPrevious] = useState<string | null>(null);

	const receive = useCallback((text: string) => {
		// Answers put the usable text first and their notes after a "---" line: take the text only.
		setSuggestion(text.split(/\n\s*-{3,}\s*(\n|$)/)[0]!.trim());
		setPrevious(null);
	}, [setPrevious, setSuggestion]);
	useAssistantApply("Use in my idea", receive);

	const tooLong = (suggestion?.trim().length ?? 0) > IDEA_MAX;
	const applySuggestion = () => {
		const text = suggestion?.trim();
		if (!text || tooLong) return;
		setPrevious(form.originalIdea);
		autosave.set({ originalIdea: text });
		setSelectedPage({ movieId: movie.id, index: 0 });
		setSuggestion(null);
	};
	const undo = () => {
		if (previous === null) return;
		autosave.set({ originalIdea: previous });
		setPrevious(null);
	};
	const addPage = () => {
		const nextPages = [...pages, ""];
		autosave.set({ originalIdea: joinIdeaPages(nextPages) });
		setSelectedPage({ movieId: movie.id, index: nextPages.length - 1 });
	};
	const updatePage = (content: string) => {
		const nextPages = [...pages];
		nextPages[activePage] = content.split(IDEA_PAGE_BREAK).join("");
		autosave.set({ originalIdea: joinIdeaPages(nextPages) });
	};

	return (
		<div className="ws-idea-layout">
			{previous !== null && (
				<Notice type="success" onDismiss={() => setPrevious(null)}>
					Your idea now uses the suggestion from the chat.{" "}
					<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={undo}>
						Undo
					</button>
				</Notice>
			)}

			<div className="ws-doc-meta ws-doc-meta-center">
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
				<span className="ws-doc-save">
					<SaveStatus autosave={autosave} />
				</span>
			</div>
			<div className="ws-idea-canvas">
				<aside className="ws-idea-pages" aria-label="Idea pages">
					<div className="ws-idea-pages-heading">
						<strong>Pages</strong>
						<span>{pages.length} {pages.length === 1 ? "page" : "pages"}</span>
					</div>
					<div className="ws-idea-page-list">
						{pages.map((page, index) => (
							<button
								key={index}
								type="button"
								className={`ws-idea-page-item${index === activePage ? " is-active" : ""}`}
								onClick={() => setSelectedPage({ movieId: movie.id, index })}
								aria-label={`Open page ${index + 1}`}
								aria-current={index === activePage ? "page" : undefined}
							>
								<span className="ws-idea-page-thumb">
									<span className="ws-idea-thumb-text">{page.trim() || "Blank page"}</span>
								</span>
								<span className="ws-idea-page-number">{index + 1}</span>
							</button>
						))}
					</div>
					<button type="button" className="ws-idea-add-page" onClick={addPage}>
						<FiPlus size={15} /> New Page
					</button>
				</aside>
				<label className="ws-idea-paper">
					<span className="ff-sr-only">Your idea</span>
					<AutoTextarea
						className="ws-writing ws-idea-writing"
						minRows={14}
						maxLength={activePageMaxLength}
						value={activeContent}
						onChange={(e) => updatePage(e.target.value)}
						placeholder="Describe your idea in a few sentences. Example: A radio operator hears her missing brother's voice on an emergency channel. Then ask Scripta AI in the chat to help you develop it."
					/>
				</label>
			</div>

			{suggestion !== null && (
				<AIReviewPanel
					title="Suggestion from the chat"
					description="Edit it if you like. Your idea changes only when you click “Use as my idea”."
					status="idle"
					acceptLabel="Use as my idea"
					onAccept={applySuggestion}
					onReject={() => setSuggestion(null)}
				>
					<AutoTextarea className="ws-doc-input" minRows={4} value={suggestion} onChange={(e) => setSuggestion(e.target.value)} aria-label="Suggested idea" />
					{tooLong && (
						<p className="ff-hint" role="alert">
							This is longer than an idea can be ({IDEA_MAX} characters). Shorten it before using it.
						</p>
					)}
				</AIReviewPanel>
			)}

			{movie.workflow?.idea && (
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
		</div>
	);
}
