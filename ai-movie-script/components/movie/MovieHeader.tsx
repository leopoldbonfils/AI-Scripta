"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiCheck, FiChevronDown, FiEdit3, FiExternalLink, FiMessageSquare, FiMoreHorizontal, FiSidebar, FiTrash2 } from "react-icons/fi";
import { Movie, UpdateMovieInput, WorkflowStep } from "../../types/movie";
import { Modal } from "../ui/Modal";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";
import { clearNewMovieWorkspace } from "../../lib/newMovieNav";

export const WORKFLOW_STEPS: Array<{ id: WorkflowStep; label: string }> = [
	{ id: "idea", label: "Idea" },
	{ id: "story", label: "Story" },
	{ id: "characters", label: "Characters" },
	{ id: "outline", label: "Outline" },
	{ id: "screenplay", label: "Screenplay" },
	{ id: "export", label: "Export" },
];

export function isStepDone(movie: Movie, step: WorkflowStep): boolean {
	const wf = movie.workflow;
	if (!wf) return false;
	if (step === "export") return false;
	return wf[step];
}

/** Hides the app's navigation sidebar while writing (remembered in this browser). */
const FOCUS_KEY = "scripta:focus-mode";

function useFocusMode(): [boolean, () => void] {
	const [on, setOn] = useState(false);
	useEffect(() => {
		try {
			// eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
			setOn(localStorage.getItem(FOCUS_KEY) === "1");
		} catch {
			// Storage unavailable: start with the sidebar shown.
		}
	}, []);
	useEffect(() => {
		document.body.classList.toggle("ws-focus", on);
		return () => document.body.classList.remove("ws-focus");
	}, [on]);
	const toggle = () =>
		setOn((value) => {
			try {
				localStorage.setItem(FOCUS_KEY, value ? "0" : "1");
			} catch {
				// Ignore
			}
			return !value;
		});
	return [on, toggle];
}

/** Closes a popup menu on an outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!open) return;
		const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
		const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
		document.addEventListener("mousedown", onClick);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onClick);
			document.removeEventListener("keydown", onKey);
		};
	}, [open, close]);
	return ref;
}

interface MovieToolbarProps {
	movie: Movie;
	activeStep: WorkflowStep;
	onUpdate: (data: UpdateMovieInput) => Promise<unknown>;
	onDelete: () => Promise<void>;
	chatOpen: boolean;
	onToggleChat: () => void;
}

/**
 * The editor's toolbar: the six workflow stages (a dropdown showing done / current / next),
 * movie actions (edit details, delete, back to movies), Export, and the chat toggle.
 */
export function MovieToolbar({ movie, activeStep, onUpdate, onDelete, chatOpen, onToggleChat }: MovieToolbarProps) {
	const router = useRouter();
	const [focus, toggleFocus] = useFocusMode();
	const [stagesOpen, setStagesOpen] = useState(false);
	const [moreOpen, setMoreOpen] = useState(false);
	const stagesRef = useDismiss(stagesOpen, () => setStagesOpen(false));
	const moreRef = useDismiss(moreOpen, () => setMoreOpen(false));

	const [isEditOpen, setIsEditOpen] = useState(false);
	const [isDeleteOpen, setIsDeleteOpen] = useState(false);
	const [form, setForm] = useState({ title: movie.title, genre: movie.genre || "", tone: movie.tone || "" });
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const openEdit = () => {
		setMoreOpen(false);
		setForm({ title: movie.title, genre: movie.genre || "", tone: movie.tone || "" });
		setError(null);
		setIsEditOpen(true);
	};

	const saveEdit = async () => {
		if (!form.title.trim()) {
			setError("The title cannot be empty.");
			return;
		}
		setBusy(true);
		setError(null);
		try {
			// Only what changed here, so this never undoes an edit made elsewhere.
			const changes: UpdateMovieInput = {};
			if (form.title.trim() !== movie.title) changes.title = form.title.trim();
			if (form.genre.trim() !== (movie.genre || "")) changes.genre = form.genre.trim();
			if (form.tone.trim() !== (movie.tone || "")) changes.tone = form.tone.trim();
			if (Object.keys(changes).length > 0) await onUpdate(changes);
			setIsEditOpen(false);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save changes.");
		} finally {
			setBusy(false);
		}
	};

	const confirmDelete = async () => {
		setBusy(true);
		try {
			await onDelete();
			router.push("/movies");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not delete the movie.");
			setBusy(false);
		}
	};

	const nextStep = movie.workflow?.nextStep;
	const index = WORKFLOW_STEPS.findIndex((s) => s.id === activeStep);
	const doneCount = WORKFLOW_STEPS.filter((s) => isStepDone(movie, s.id)).length;

	return (
		<div className="wt-bar" role="toolbar" aria-label="Editor toolbar">
			<div className="wt-left">
				<button type="button" className="wt-icon" onClick={toggleFocus} aria-pressed={focus} title={focus ? "Show the menu" : "Hide the menu"} aria-label={focus ? "Show the menu" : "Hide the menu"}>
					<FiSidebar size={18} />
				</button>
			</div>

			<div className="wt-center">
				<div className="wt-menu" ref={stagesRef}>
					<button type="button" className="wt-stage" onClick={() => setStagesOpen((o) => !o)} aria-haspopup="menu" aria-expanded={stagesOpen}>
						<span className="wt-stage-num">{index + 1}</span>
						{WORKFLOW_STEPS[index]?.label}
						<FiChevronDown size={15} />
					</button>
					{stagesOpen && (
						<div className="wt-pop wt-pop-center" role="menu" aria-label="Movie writing steps">
							<div className="wt-pop-head">
								{doneCount} of 5 stages done · {movie.progress ?? 0}% complete
							</div>
							{WORKFLOW_STEPS.map((s, i) => {
								const done = isStepDone(movie, s.id);
								const active = s.id === activeStep;
								return (
									<Link
										key={s.id}
										href={`/movies/${movie.id}/${s.id}`}
										role="menuitem"
										className={`wt-pop-item${active ? " is-active" : ""}`}
										aria-current={active ? "step" : undefined}
										onClick={() => setStagesOpen(false)}
									>
										<span className={`wt-dot${done ? " is-done" : ""}`}>{done ? <FiCheck size={11} strokeWidth={3} /> : i + 1}</span>
										<span style={{ flex: 1 }}>{s.label}</span>
										{s.id === nextStep && !done && <span className="wt-tag">Next</span>}
										{done && <span className="wt-tag wt-tag-done">Done</span>}
									</Link>
								);
							})}
						</div>
					)}
				</div>

				<div className="wt-menu" ref={moreRef}>
					<button type="button" className="wt-icon" onClick={() => setMoreOpen((o) => !o)} aria-haspopup="menu" aria-expanded={moreOpen} aria-label="More actions" title="More actions">
						<FiMoreHorizontal size={19} />
					</button>
					{moreOpen && (
						<div className="wt-pop wt-pop-center" role="menu">
							<button type="button" role="menuitem" className="wt-pop-item" onClick={openEdit}>
								<FiEdit3 /> Edit details
							</button>
							<Link href="/movies" role="menuitem" className="wt-pop-item" onClick={clearNewMovieWorkspace}>
								<FiArrowLeft /> Back to My Movies
							</Link>
							<button
								type="button"
								role="menuitem"
								className="wt-pop-item is-danger"
								onClick={() => {
									setMoreOpen(false);
									setIsDeleteOpen(true);
								}}
							>
								<FiTrash2 /> Delete movie
							</button>
						</div>
					)}
				</div>
			</div>

			<div className="wt-right">
				<Link href={`/movies/${movie.id}/export`} className="wt-export">
					<FiExternalLink size={16} /> Export
				</Link>
				<button
					type="button"
					className={`wt-icon${chatOpen ? " is-on" : ""}`}
					onClick={onToggleChat}
					aria-pressed={chatOpen}
					aria-label={chatOpen ? "Hide chat" : "Show chat"}
					title={chatOpen ? "Hide chat" : "Show chat"}
				>
					<FiMessageSquare size={18} />
				</button>
			</div>

			<Modal
				isOpen={isEditOpen}
				onClose={() => !busy && setIsEditOpen(false)}
				title="Edit movie details"
				footer={
					<>
						<button type="button" className="ff-btn ff-btn-secondary" onClick={() => setIsEditOpen(false)} disabled={busy}>
							Cancel
						</button>
						<button type="button" className="ff-btn ff-btn-primary" onClick={saveEdit} disabled={busy}>
							{busy && <span className="ff-spinner" />}
							Save
						</button>
					</>
				}
			>
				<div className="ff-stack">
					{error && <Notice type="error">{error}</Notice>}
					<label className="ff-field">
						<span className="ff-label">Title</span>
						<input className="ff-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
					</label>
					<div className="ff-grid-2">
						<label className="ff-field">
							<span className="ff-label">Genre</span>
							<input className="ff-input" value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} placeholder="e.g. Drama" />
						</label>
						<label className="ff-field">
							<span className="ff-label">Tone</span>
							<input className="ff-input" value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} placeholder="e.g. Suspenseful" />
						</label>
					</div>
				</div>
			</Modal>

			<ConfirmDialog
				isOpen={isDeleteOpen}
				title="Delete this movie?"
				confirmLabel="Delete permanently"
				danger
				busy={busy}
				onConfirm={confirmDelete}
				onCancel={() => setIsDeleteOpen(false)}
			>
				<strong>{movie.title}</strong> and everything in it (story, characters, outline, screenplay and versions)
				will be deleted permanently. This cannot be undone.
				{error && (
					<div style={{ marginTop: 12 }}>
						<Notice type="error">{error}</Notice>
					</div>
				)}
			</ConfirmDialog>
		</div>
	);
}
