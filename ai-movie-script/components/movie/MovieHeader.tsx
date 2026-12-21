"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiEdit3, FiTrash2, FiCheck } from "react-icons/fi";
import { Movie, UpdateMovieInput, WorkflowStep } from "../../types/movie";
import { Modal } from "../ui/Modal";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";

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

interface MovieHeaderProps {
	movie: Movie;
	activeStep: WorkflowStep;
	onUpdate: (data: UpdateMovieInput) => Promise<unknown>;
	onDelete: () => Promise<void>;
}

/**
 * Movie title, Edit/Delete, and the six-step progress navigation.
 * Each step shows whether it is done, current, or the suggested next step.
 */
export function MovieHeader({ movie, activeStep, onUpdate, onDelete }: MovieHeaderProps) {
	const router = useRouter();
	const [isEditOpen, setIsEditOpen] = useState(false);
	const [isDeleteOpen, setIsDeleteOpen] = useState(false);
	const [form, setForm] = useState({ title: movie.title, genre: movie.genre || "", tone: movie.tone || "" });
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const openEdit = () => {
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

	return (
		<header className="ff-movie-header">
			<div className="ff-row-between">
				<div className="ff-row" style={{ gap: 14 }}>
					<Link href="/movies" className="ff-btn ff-btn-secondary ff-btn-sm" aria-label="Back to Movies">
						<FiArrowLeft /> Movies
					</Link>
					<div>
						<h1 className="ff-movie-title">{movie.title}</h1>
						<div className="ff-row ff-small ff-muted" style={{ gap: 8, marginTop: 2 }}>
							{movie.genre && <span className="ff-badge">{movie.genre}</span>}
							{movie.tone && <span>{movie.tone}</span>}
							<span>{movie.progress ?? 0}% complete</span>
						</div>
					</div>
				</div>
				<div className="ff-row">
					<button type="button" className="ff-btn ff-btn-secondary ff-btn-sm" onClick={openEdit}>
						<FiEdit3 /> Edit details
					</button>
					<button type="button" className="ff-btn ff-btn-danger ff-btn-sm" onClick={() => setIsDeleteOpen(true)}>
						<FiTrash2 /> Delete
					</button>
				</div>
			</div>

			<nav className="ff-steps" aria-label="Movie writing steps">
				{WORKFLOW_STEPS.map((step, index) => {
					const done = isStepDone(movie, step.id);
					const active = step.id === activeStep;
					const isNext = step.id === nextStep;
					const state = done ? "Done" : isNext ? "Next" : active ? "In progress" : "To do";
					return (
						<Link
							key={step.id}
							href={`/movies/${movie.id}/${step.id}`}
							className={`ff-step${done ? " is-done" : ""}${active ? " is-active" : ""}${isNext ? " is-next" : ""}`}
							aria-current={active ? "step" : undefined}
						>
							<span className="ff-step-num">{done ? <FiCheck size={13} /> : index + 1}</span>
							<span className="ff-step-label">
								{step.label}
								<span className="ff-step-state">{state}</span>
							</span>
						</Link>
					);
				})}
			</nav>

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
		</header>
	);
}
