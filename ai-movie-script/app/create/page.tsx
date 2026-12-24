"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FiAlertCircle, FiArrowLeft, FiArrowRight, FiCheck, FiEdit3 } from "react-icons/fi";
import { HiSparkles } from "react-icons/hi2";
import { movieService } from "../../services/movieService";
import { movieStore } from "../../store/movieStore";
import { readDraft, useDraft, writeDraft } from "../../lib/drafts";
import { markNewMovieWorkspace } from "../../lib/newMovieNav";
import { useMovie } from "../../hooks/useMovie";
import { DEFAULT_WRITING_LANGUAGE, GENRES, TONES, WRITING_LANGUAGES } from "../../lib/workflowOptions";
import { Movie, UpdateMovieInput } from "../../types/movie";
import { SetupCharacters } from "../../components/setup/SetupCharacters";
import { AssistantPanel, assistantHistoryKey } from "../../components/ai/AssistantPanel";

type SetupStep = "info" | "characters" | "start";

const STEPS: Array<{ id: SetupStep; label: string }> = [
	{ id: "info", label: "Movie information" },
	{ id: "characters", label: "Characters" },
	{ id: "start", label: "Start writing" },
];

/** The idea itself is written later, on the workspace's Idea stage. */
type InfoForm = { title: string; genre: string; tone: string; language?: string };
const EMPTY_INFO: InfoForm = { title: "", genre: "Drama", tone: "Suspenseful", language: DEFAULT_WRITING_LANGUAGE };

function SetupProgress({ current }: { current: SetupStep }) {
	const index = STEPS.findIndex((s) => s.id === current);
	return (
		<ol className="setup-progress" aria-label="Setup steps">
			{STEPS.map((s, i) => (
				<li key={s.id} className={`${i < index ? "is-done" : ""}${i === index ? " is-active" : ""}`} aria-current={i === index ? "step" : undefined}>
					<span className="setup-progress-num">{i < index ? <FiCheck size={13} strokeWidth={3} /> : i + 1}</span>
					<span>{s.label}</span>
				</li>
			))}
		</ol>
	);
}

function Pills({ options, value, onChange, disabled }: { options: string[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
	return (
		<div className="setup-pills">
			{[...new Set([...options, ...(value ? [value] : [])])].map((o) => (
				<button
					type="button"
					key={o}
					className={`setup-pill${value === o ? " is-active" : ""}`}
					onClick={() => onChange(value === o ? "" : o)}
					aria-pressed={value === o}
					disabled={disabled}
				>
					{o}
				</button>
			))}
		</div>
	);
}

/** Step 1: create the movie, or update it when the writer comes back to this step. */
function InfoStep({ movie, onDone }: { movie: Movie | null; onDone: (movie: Movie) => void }) {
	// Remembered until the movie is created, so leaving this page does not lose what was typed.
	const [draft, setDraft] = useDraft<InfoForm>(movie ? `setup:${movie.id}` : "new-movie");
	const form: InfoForm = draft ?? (movie ? { title: movie.title, genre: movie.genre ?? "", tone: movie.tone ?? "", language: movie.language || DEFAULT_WRITING_LANGUAGE } : EMPTY_INFO);
	const set = (patch: Partial<InfoForm>) => setDraft({ ...form, ...patch });
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(null);
		setBusy(true);
		try {
			let saved: Movie;
			if (movie) {
				const changes: UpdateMovieInput = {};
				if ((form.title.trim() || movie.title) !== movie.title) changes.title = form.title.trim();
				if (form.genre !== (movie.genre ?? "")) changes.genre = form.genre;
				if (form.tone !== (movie.tone ?? "")) changes.tone = form.tone;
				if (form.language && form.language !== movie.language) changes.language = form.language;
				// Only what changed, with the values it replaces, so an edit made elsewhere is never undone.
				const known: Record<string, string | null> = { title: movie.title, genre: movie.genre, tone: movie.tone, language: movie.language };
				const base = Object.fromEntries(Object.keys(changes).map((k) => [k, known[k] ?? null]));
				saved = Object.keys(changes).length ? await movieService.updateMovie(movie.id, { ...changes, base }) : movie;
			} else {
				saved = await movieService.createMovie({
					title: form.title.trim() || "Untitled Movie",
					genre: form.genre || undefined,
					tone: form.tone || undefined,
					language: form.language || DEFAULT_WRITING_LANGUAGE,
				});
				movieStore.addMovie(saved);
				markNewMovieWorkspace(saved.id);
				// Keep the conversation with Scripta AI: it continues on the movie's Idea stage.
				const chat = readDraft(assistantHistoryKey(null, "idea"));
				if (chat) {
					writeDraft(assistantHistoryKey(saved.id, "idea"), chat);
					writeDraft(assistantHistoryKey(null, "idea"), null);
				}
			}
			setDraft(null);
			onDone(saved);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save the movie. Please check your connection and try again.");
			setBusy(false);
		}
	};

	return (
		<form onSubmit={submit} className="ff-stack" style={{ gap: 16 }}>
			{error && (
				<div className="ff-notice ff-notice-error" role="alert">
					<FiAlertCircle size={17} style={{ flexShrink: 0 }} />
					<span>{error}</span>
				</div>
			)}
			<label className="ff-field">
				<span className="ws-field-label">
					Movie title <span className="ff-muted" style={{ fontWeight: 400 }}>(optional, the AI can suggest one)</span>
				</span>
				<input
					className="ff-input"
					value={form.title}
					onChange={(e) => set({ title: e.target.value })}
					placeholder="Example: The Last Signal"
					maxLength={255}
					disabled={busy}
					autoFocus
				/>
			</label>
			<div className="ff-field">
				<span className="ws-field-label">Genre</span>
				<Pills options={GENRES} value={form.genre} onChange={(genre) => set({ genre })} disabled={busy} />
			</div>
			<div className="ff-field">
				<span className="ws-field-label">Tone or feeling</span>
				<Pills options={TONES} value={form.tone} onChange={(tone) => set({ tone })} disabled={busy} />
			</div>
			<label className="ff-field">
				<span className="ws-field-label">
					Writing language <span className="ff-muted" style={{ fontWeight: 400 }}>(Scripta AI writes and answers in it)</span>
				</span>
				<select
					className="ff-select"
					value={form.language || DEFAULT_WRITING_LANGUAGE}
					onChange={(e) => set({ language: e.target.value })}
					disabled={busy}
				>
					{WRITING_LANGUAGES.map((l) => (
						<option key={l.value} value={l.value}>
							{l.label}
						</option>
					))}
				</select>
			</label>
			<div className="setup-actions">
				<span />
				<button type="submit" className="ff-btn ff-btn-primary" disabled={busy}>
					{busy ? <span className="ff-spinner" /> : null}
					{movie ? "Save and continue" : "Create movie and continue"} <FiArrowRight />
				</button>
			</div>
		</form>
	);
}

function CreateMovieFlow() {
	const router = useRouter();
	const params = useSearchParams();
	const movieId = params?.get("movie") ?? "";
	const requested = (params?.get("step") as SetupStep | null) ?? "info";
	const step: SetupStep = movieId && STEPS.some((s) => s.id === requested) ? requested : "info";
	const { movie, isLoading, reload } = useMovie(movieId || null);

	const go = (next: SetupStep, id = movieId) => router.replace(`/create?movie=${id}&step=${next}`);
	const index = STEPS.findIndex((s) => s.id === step);
	const hasIdea = (movie?.originalIdea ?? "").trim().length >= 3;
	// Before the movie exists, Scripta AI works from the unsaved form.
	const [newMovie] = useDraft<InfoForm>("new-movie");
	const unsaved = newMovie ?? EMPTY_INFO;

	return (
		<div className="setup">
			<div className="setup-ai">
				<AssistantPanel
					movie={movie}
					draft={{ title: unsaved.title, genre: unsaved.genre, tone: unsaved.tone, language: unsaved.language }}
					stage={step === "characters" ? "characters" : "idea"}
				/>
			</div>
			<div className="setup-inner">
				<header className="setup-header">
					<h1 className="setup-title">
						{step === "info" ? "Let's create your movie." : step === "characters" ? "Who is in your story?" : "You're ready to write."}
					</h1>
					<p className="setup-subtitle">
						{step === "info"
							? "Start with the basics. You can change everything later."
							: step === "characters"
								? "Add the characters you already have in mind. You can edit them, or let the AI suggest more, at any time."
								: "Your writing workspace has a large editor and Scripta AI beside you at every stage."}
					</p>
				</header>

				<SetupProgress current={step} />

				<div className="setup-card">
					{movieId && isLoading && !movie ? (
						<span className="ff-row ff-muted">
							<span className="ff-spinner" /> Loading your movie…
						</span>
					) : movieId && !movie ? (
						<div className="ff-empty">
							<strong>Movie not found</strong>
							<button type="button" className="ff-btn ff-btn-secondary" onClick={() => router.replace("/create")}>
								Start a new movie
							</button>
						</div>
					) : step === "info" ? (
						<InfoStep movie={movie} onDone={(saved) => go("characters", saved.id)} />
					) : step === "characters" && movie ? (
						<>
							<SetupCharacters movie={movie} characters={movie.characters ?? []} onChanged={reload} />
							<div className="setup-actions">
								<button type="button" className="ff-btn ff-btn-secondary" onClick={() => go("info")}>
									<FiArrowLeft /> Back
								</button>
								<button type="button" className="ff-btn ff-btn-primary" onClick={() => go("start")}>
									Save and continue <FiArrowRight />
								</button>
							</div>
						</>
					) : movie ? (
						<div className="ff-stack" style={{ gap: 20 }}>
							<dl className="setup-summary">
								<div>
									<dt>Title</dt>
									<dd>{movie.title}</dd>
								</div>
								<div>
									<dt>Genre · Tone</dt>
									<dd>{[movie.genre, movie.tone].filter(Boolean).join(" · ") || "Not set"}</dd>
								</div>
								<div>
									<dt>Characters</dt>
									<dd>{movie.characters?.length ? movie.characters.map((c) => c.name).join(", ") : "None yet"}</dd>
								</div>
								{movie.originalIdea?.trim() && (
									<div>
										<dt>Idea</dt>
										<dd>{movie.originalIdea.trim()}</dd>
									</div>
								)}
							</dl>
							<div className="setup-actions">
								<button type="button" className="ff-btn ff-btn-secondary" onClick={() => go("characters")}>
									<FiArrowLeft /> Back
								</button>
								<div className="ff-row">
									<button type="button" className="ff-btn ff-btn-secondary" onClick={() => { markNewMovieWorkspace(movie.id); router.push(`/movies/${movie.id}/idea`); }}>
										<FiEdit3 /> Open workspace
									</button>
									{hasIdea && (
										<button type="button" className="ff-btn ff-btn-primary" onClick={() => { markNewMovieWorkspace(movie.id); router.push(`/movies/${movie.id}/idea?develop=1`); }}>
											<HiSparkles /> Open and develop my idea with AI
										</button>
									)}
								</div>
							</div>
						</div>
					) : null}
				</div>
				<p className="setup-step-note">
					Step {index + 1} of {STEPS.length}
				</p>
			</div>
		</div>
	);
}

export default function CreateMoviePage() {
	return (
		<Suspense fallback={null}>
			<CreateMovieFlow />
		</Suspense>
	);
}
