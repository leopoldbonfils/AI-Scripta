"use client";

import { useEffect, useState } from "react";
import { FiDownload, FiPlus, FiTrash2, FiUser } from "react-icons/fi";
import { Character, CreateCharacterInput } from "../../types/character";
import { Movie } from "../../types/movie";
import { characterService } from "../../services/characterService";
import { movieService } from "../../services/movieService";
import { errorMessage } from "../../hooks/useProposal";
import { useDraft } from "../../lib/drafts";
import { Notice } from "../ui/Notice";

const ROLES = ["Protagonist", "Antagonist", "Supporting", "Mentor", "Friend", "Love interest", "Other"];

type NewCharacter = { name: string; role: string; description: string };
const EMPTY: NewCharacter = { name: "", role: "", description: "" };

/** The fields copied when a character is reused from another movie. */
function copyOf(c: Character): CreateCharacterInput {
	const input: CreateCharacterInput = { name: c.name };
	for (const key of ["age", "role", "personality", "background", "goals", "fears", "characterArc", "description"] as const) {
		const value = c[key];
		if (value) input[key] = value;
	}
	return input;
}

/**
 * Setup step 2: build the cast. New characters are saved to the movie right away; characters
 * from the writer's other movies can be copied in. Everything stays editable on the Characters step.
 */
export function SetupCharacters({ movie, characters, onChanged }: { movie: Movie; characters: Character[]; onChanged: () => Promise<void> }) {
	const [form, setForm] = useDraft<NewCharacter>(`${movie.id}:setup-character`);
	const value = form ?? EMPTY;
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

	// Reusing characters from other movies.
	const [otherMovies, setOtherMovies] = useState<Movie[] | null>(null);
	const [sourceId, setSourceId] = useState("");
	const [sourceCharacters, setSourceCharacters] = useState<Character[] | null>(null);
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [loadingSource, setLoadingSource] = useState(false);

	const have = new Set(characters.map((c) => c.name.trim().toLowerCase()));

	useEffect(() => {
		movieService
			.getMovies({ limit: 50, sortBy: "updatedAt", sortOrder: "desc" })
			.then((res) => setOtherMovies(res.items.filter((m) => m.id !== movie.id)))
			.catch(() => setOtherMovies([]));
	}, [movie.id]);

	const chooseSource = async (id: string) => {
		setSourceId(id);
		setPicked(new Set());
		setSourceCharacters(null);
		if (!id) return;
		setLoadingSource(true);
		try {
			const res = await characterService.getCharacters(id, { limit: 100 });
			setSourceCharacters(res.items);
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setLoadingSource(false);
		}
	};

	const add = async () => {
		const name = value.name.trim();
		if (!name) return setMessage({ type: "error", text: "A character needs a name." });
		if (have.has(name.toLowerCase())) return setMessage({ type: "error", text: `${name} is already in your cast.` });
		setBusy(true);
		setMessage(null);
		try {
			await characterService.createCharacter(movie.id, {
				name,
				role: value.role || undefined,
				description: value.description.trim() || undefined,
			});
			setForm(null);
			await onChanged();
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setBusy(false);
		}
	};

	const importPicked = async () => {
		const chosen = (sourceCharacters ?? []).filter((c) => picked.has(c.id) && !have.has(c.name.trim().toLowerCase()));
		if (!chosen.length) return;
		setBusy(true);
		setMessage(null);
		const failed: string[] = [];
		for (const c of chosen) {
			try {
				await characterService.createCharacter(movie.id, copyOf(c));
			} catch {
				failed.push(c.name);
			}
		}
		setPicked(new Set());
		await onChanged();
		setBusy(false);
		setMessage(
			failed.length
				? { type: "error", text: `Could not add: ${failed.join(", ")}. The others were added.` }
				: { type: "success", text: `Added ${chosen.length} character(s) to ${movie.title}.` }
		);
	};

	const remove = async (c: Character) => {
		setBusy(true);
		setMessage(null);
		try {
			await characterService.deleteCharacter(c.id);
			await onChanged();
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="ff-stack" style={{ gap: 20 }}>
			{message && (
				<Notice type={message.type} onDismiss={() => setMessage(null)}>
					{message.text}
				</Notice>
			)}

			<section className="setup-block">
				<h3 className="setup-block-title">
					Your cast <span className="ff-badge">{characters.length}</span>
				</h3>
				{characters.length === 0 ? (
					<p className="ff-muted" style={{ margin: 0 }}>
						No characters yet. Add them below, or skip this step: the AI can suggest a cast later.
					</p>
				) : (
					<ul className="setup-cast">
						{characters.map((c) => (
							<li key={c.id}>
								<span className="setup-cast-avatar" aria-hidden>
									{c.name.charAt(0).toUpperCase()}
								</span>
								<div style={{ minWidth: 0, flex: 1 }}>
									<strong>{c.name}</strong>
									<span className="ff-small ff-muted">{[c.role, c.description].filter(Boolean).join(" · ") || "No details yet"}</span>
								</div>
								<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => void remove(c)} disabled={busy} aria-label={`Remove ${c.name}`}>
									<FiTrash2 />
								</button>
							</li>
						))}
					</ul>
				)}
			</section>

			<section className="setup-block">
				<h3 className="setup-block-title">
					<FiUser /> Create a new character
				</h3>
				<div className="ff-grid-2">
					<label className="ff-field">
						<span className="ff-label">Name</span>
						<input className="ff-input" value={value.name} maxLength={100} onChange={(e) => setForm({ ...value, name: e.target.value })} placeholder="e.g. Mara Ellis" />
					</label>
					<label className="ff-field">
						<span className="ff-label">Role</span>
						<select className="ff-select" value={value.role} onChange={(e) => setForm({ ...value, role: e.target.value })}>
							<option value="">Choose a role</option>
							{ROLES.map((r) => (
								<option key={r}>{r}</option>
							))}
						</select>
					</label>
				</div>
				<label className="ff-field">
					<span className="ff-label">Short description</span>
					<textarea
						className="ff-textarea"
						rows={2}
						value={value.description}
						onChange={(e) => setForm({ ...value, description: e.target.value })}
						placeholder="Who are they, and what do they want?"
					/>
				</label>
				<div>
					<button type="button" className="ff-btn ff-btn-primary" onClick={() => void add()} disabled={busy || !value.name.trim()}>
						{busy ? <span className="ff-spinner" /> : <FiPlus />} Add character
					</button>
				</div>
			</section>

			<section className="setup-block">
				<h3 className="setup-block-title">
					<FiDownload /> Use characters from another movie
				</h3>
				{otherMovies === null ? (
					<span className="ff-row ff-muted">
						<span className="ff-spinner" /> Loading your movies…
					</span>
				) : otherMovies.length === 0 ? (
					<p className="ff-muted" style={{ margin: 0 }}>
						You have no other movies yet.
					</p>
				) : (
					<>
						<label className="ff-field">
							<span className="ff-label">Movie</span>
							<select className="ff-select" value={sourceId} onChange={(e) => void chooseSource(e.target.value)}>
								<option value="">Choose a movie</option>
								{otherMovies.map((m) => (
									<option key={m.id} value={m.id}>
										{m.title}
									</option>
								))}
							</select>
						</label>
						{loadingSource && (
							<span className="ff-row ff-muted">
								<span className="ff-spinner" /> Loading characters…
							</span>
						)}
						{sourceCharacters && sourceCharacters.length === 0 && <p className="ff-muted" style={{ margin: 0 }}>That movie has no characters.</p>}
						{sourceCharacters && sourceCharacters.length > 0 && (
							<>
								<ul className="setup-pick">
									{sourceCharacters.map((c) => {
										const already = have.has(c.name.trim().toLowerCase());
										return (
											<li key={c.id}>
												<label className={already ? "is-disabled" : undefined}>
													<input
														type="checkbox"
														disabled={already}
														checked={picked.has(c.id)}
														onChange={(e) => {
															const next = new Set(picked);
															if (e.target.checked) next.add(c.id);
															else next.delete(c.id);
															setPicked(next);
														}}
													/>
													<span>
														<strong>{c.name}</strong>
														<span className="ff-small ff-muted">{already ? "Already in your cast" : c.role || c.description || ""}</span>
													</span>
												</label>
											</li>
										);
									})}
								</ul>
								<div>
									<button type="button" className="ff-btn ff-btn-secondary" onClick={() => void importPicked()} disabled={busy || picked.size === 0}>
										{busy ? <span className="ff-spinner" /> : <FiPlus />} Add {picked.size || ""} selected
									</button>
								</div>
								<span className="ff-hint">A copy is added to this movie. The original movie is not changed.</span>
							</>
						)}
					</>
				)}
			</section>
		</div>
	);
}
