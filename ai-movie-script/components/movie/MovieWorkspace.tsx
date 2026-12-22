"use client";

import Link from "next/link";
import { KeyboardEvent, PointerEvent, ReactNode, useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { useMovie } from "../../hooks/useMovie";
import { autosaveRegistry, flushAutosaves } from "../../lib/autosave";
import { Movie, WorkflowStep } from "../../types/movie";
import { MovieToolbar, WORKFLOW_STEPS } from "./MovieHeader";
import { AssistantFocus, AssistantFocusContext } from "./WorkspaceContext";
import { AssistantPanel } from "../ai/AssistantPanel";
import { Notice } from "../ui/Notice";

export interface StepContext {
	movie: Movie;
	/** Refreshes movie data in place after a change. */
	reload: () => Promise<void>;
	/** Applies a saved change to the loaded movie without reloading it. */
	patchMovie: (change: (movie: Movie) => Movie) => void;
}

interface MovieWorkspaceProps {
	step: WorkflowStep;
	title: string;
	intro: ReactNode;
	children: (ctx: StepContext) => ReactNode;
}

/** The chat's width and whether it is shown, remembered in this browser. */
const WIDTH_KEY = "scripta:assistant-width";
const COLLAPSED_KEY = "scripta:assistant-collapsed";
const DEFAULT_WIDTH = 420;
const MIN_WIDTH = 300;
const MAX_WIDTH = 720;
/** Below this width the chat opens as a drawer over the editor. */
const NARROW_SCREEN = 1100;

function readNumber(key: string, fallback: number): number {
	try {
		const value = Number(localStorage.getItem(key));
		return Number.isFinite(value) && value > 0 ? value : fallback;
	} catch {
		return fallback;
	}
}

function remember(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Storage unavailable: the choice lasts until the page is reloaded.
	}
}

const countWords = (...texts: Array<string | null | undefined>) =>
	texts.reduce((sum, t) => sum + ((t ?? "").trim() ? (t ?? "").trim().split(/\s+/).length : 0), 0);

/** The status bar's figure for each stage, from the saved movie. */
function stageStat(movie: Movie, step: WorkflowStep): string {
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
	switch (step) {
		case "idea":
			return plural(countWords(movie.originalIdea), "word");
		case "story": {
			const s = movie.story;
			return plural(countWords(s?.logline, s?.synopsis, s?.beginning, s?.middle, s?.ending, s?.theme, s?.setting), "word");
		}
		case "characters":
			return plural(movie.characters?.length ?? 0, "character");
		case "outline":
			return `${plural(movie.acts?.length ?? 0, "act")} · ${plural(movie.scenes?.length ?? 0, "scene")}`;
		default:
			return plural(countWords(...(movie.scenes ?? []).map((s) => s.content)), "word");
	}
}

/**
 * Editor (left) and chat (right), each the full height of the window. The divider can be
 * dragged, or moved with the arrow keys; the chat can be hidden from the toolbar.
 */
function WorkspaceSplit({
	movie,
	stage,
	sceneId,
	toolbar,
	status,
	children,
}: {
	movie: Movie;
	stage: WorkflowStep;
	sceneId?: string;
	toolbar: (chat: { open: boolean; toggle: () => void }) => ReactNode;
	status: ReactNode;
	children: ReactNode;
}) {
	// This component appears only after the movie has loaded in the browser, so reading storage here is safe.
	const [width, setWidth] = useState(() => readNumber(WIDTH_KEY, DEFAULT_WIDTH));
	const [collapsed, setCollapsedState] = useState(() => {
		try {
			const stored = localStorage.getItem(COLLAPSED_KEY);
			return stored === null ? window.innerWidth < NARROW_SCREEN : stored === "1";
		} catch {
			return false;
		}
	});
	const container = useRef<HTMLDivElement>(null);
	const dragging = useRef(false);

	const setCollapsed = (value: boolean) => {
		setCollapsedState(value);
		remember(COLLAPSED_KEY, value ? "1" : "0");
	};

	const clamp = useCallback((value: number) => {
		const total = container.current?.clientWidth ?? 1400;
		// The writing area always keeps at least 45% of the space.
		return Math.round(Math.min(Math.max(value, MIN_WIDTH), Math.min(MAX_WIDTH, total * 0.55)));
	}, []);

	const resize = (value: number) => {
		const next = clamp(value);
		setWidth(next);
		remember(WIDTH_KEY, String(next));
	};

	const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
		dragging.current = true;
		e.currentTarget.setPointerCapture(e.pointerId);
		document.body.classList.add("ws-resizing");
	};
	const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
		if (!dragging.current || !container.current) return;
		const right = container.current.getBoundingClientRect().right;
		setWidth(clamp(right - e.clientX));
	};
	const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
		if (!dragging.current) return;
		dragging.current = false;
		e.currentTarget.releasePointerCapture(e.pointerId);
		document.body.classList.remove("ws-resizing");
		remember(WIDTH_KEY, String(width));
	};
	const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
		if (e.key === "ArrowLeft") resize(width + 24);
		else if (e.key === "ArrowRight") resize(width - 24);
		else if (e.key === "Home") resize(MAX_WIDTH);
		else if (e.key === "End") resize(MIN_WIDTH);
		else return;
		e.preventDefault();
	};

	return (
		<div ref={container} className={`ws${collapsed ? " is-collapsed" : ""}`} style={{ ["--ai-width" as string]: `${width}px` }}>
			<section className="ws-main" aria-label="Editor">
				{toolbar({ open: !collapsed, toggle: () => setCollapsed(!collapsed) })}
				<div className="ws-editor">{children}</div>
				{status}
			</section>

			{!collapsed && (
				<>
					<div
						className="ws-resizer"
						role="separator"
						aria-orientation="vertical"
						aria-label="Resize the chat"
						aria-valuemin={MIN_WIDTH}
						aria-valuemax={MAX_WIDTH}
						aria-valuenow={width}
						tabIndex={0}
						onPointerDown={onPointerDown}
						onPointerMove={onPointerMove}
						onPointerUp={onPointerUp}
						onPointerCancel={onPointerUp}
						onKeyDown={onKeyDown}
						onDoubleClick={() => resize(DEFAULT_WIDTH)}
					/>
					<div className="ws-ai">
						<AssistantPanel movie={movie} stage={stage} sceneId={sceneId} onCollapse={() => setCollapsed(true)} />
					</div>
					<button type="button" className="ws-ai-backdrop" aria-label="Hide chat" onClick={() => setCollapsed(true)} />
				</>
			)}
		</div>
	);
}

/**
 * Shared shell for the six workflow steps: loads the movie, then shows the toolbar, the stage
 * editor as a document, the status bar, and Scripta AI chat on the right.
 */
export function MovieWorkspace({ step, title, intro, children }: MovieWorkspaceProps) {
	const params = useParams();
	const movieId = typeof params?.movieId === "string" ? params.movieId : "";
	const { movie, isLoading, isNotFound, isUnauthorized, error, updateMovie, deleteMovie, reload, patchMovie } = useMovie(movieId);
	const { unsaved, strandedError } = useSyncExternalStore(autosaveRegistry.subscribe, autosaveRegistry.getSnapshot, autosaveRegistry.getSnapshot);
	const [focus, setFocusState] = useState<AssistantFocus>({});
	const setFocus = useCallback((next: AssistantFocus) => setFocusState((cur) => (cur.sceneId === next.sceneId ? cur : next)), []);

	if (isLoading && !movie) {
		return (
			<div className="ws-state" aria-busy="true">
				<span className="ff-spinner" /> Loading your movie…
			</div>
		);
	}

	if (!movie) {
		return (
			<div className="ws-state">
				<div className="ff-empty" style={{ maxWidth: 480 }}>
					<strong>{isNotFound || isUnauthorized ? "Movie not found" : "Could not load this movie"}</strong>
					<p>{isNotFound || isUnauthorized ? "It may have been deleted, or you do not have access." : error}</p>
					<Link href="/movies" className="ff-btn ff-btn-secondary">
						Back to Movies
					</Link>
				</div>
			</div>
		);
	}

	const index = WORKFLOW_STEPS.findIndex((s) => s.id === step);
	const prev = WORKFLOW_STEPS[index - 1];
	const next = WORKFLOW_STEPS[index + 1];

	const status = (
		<footer className="ws-status" aria-label="Status">
			<span className={strandedError ? "ws-status-problem" : undefined} role="status">
				{strandedError ? "Some changes are not saved yet" : unsaved > 0 ? "Saving…" : "Saved"}
			</span>
			<nav className="ws-status-nav" aria-label="Step navigation">
				{prev && (
					<Link href={`/movies/${movie.id}/${prev.id}`}>
						<FiArrowLeft size={13} /> {prev.label}
					</Link>
				)}
				{next && (
					<Link href={`/movies/${movie.id}/${next.id}`} className="is-next">
						Continue to {next.label} <FiArrowRight size={13} />
					</Link>
				)}
			</nav>
			<span>{stageStat(movie, step)}</span>
		</footer>
	);

	return (
		<AssistantFocusContext.Provider value={setFocus}>
			<WorkspaceSplit
				movie={movie}
				stage={step}
				sceneId={focus.sceneId}
				status={status}
				toolbar={(chat) => (
					<MovieToolbar
						movie={movie}
						activeStep={step}
						onUpdate={updateMovie}
						onDelete={deleteMovie}
						chatOpen={chat.open}
						onToggleChat={chat.toggle}
					/>
				)}
			>
				<div className={`ws-doc-page ws-stage-${step}`}>
					{/* On the Idea stage the title is edited in place, as the document's heading. */}
					{step !== "idea" && <h1 className="ws-doc-heading">{movie.title}</h1>}
					{step !== "idea" && (
						<p className="ws-doc-sub">
							<strong>{title}</strong> · {intro}
						</p>
					)}

					{/* A refresh after a change failed: say so instead of silently showing old data. */}
					{error && (
						<div style={{ marginBottom: 16 }}>
							<Notice type="warning">
								Could not refresh this movie: {error} What you see may be out of date.{" "}
								<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => void reload()}>
									Retry
								</button>
							</Notice>
						</div>
					)}

					{/* Text from a form that is no longer open could not be saved yet. */}
					{strandedError && (
						<div style={{ marginBottom: 16 }}>
							<Notice type="warning">
								Some of your earlier changes are not saved yet: {strandedError} Reopen that item to see your text.{" "}
								<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => void flushAutosaves()}>
									Retry
								</button>
							</Notice>
						</div>
					)}

					{children({ movie, reload, patchMovie })}
				</div>
			</WorkspaceSplit>
		</AssistantFocusContext.Provider>
	);
}
