"use client";

import { useState } from "react";
import { FiPlus, FiTrash2, FiUser } from "react-icons/fi";
import { Character } from "../../types/character";
import { Movie } from "../../types/movie";
import { characterService } from "../../services/characterService";
import { errorMessage } from "../../hooks/useProposal";
import { useDraft } from "../../lib/drafts";
import { Notice } from "../ui/Notice";

const ROLES = ["Protagonist", "Antagonist", "Supporting", "Mentor", "Friend", "Love interest", "Other"];

type NewCharacter = { name: string; role: string; description: string };
const EMPTY: NewCharacter = { name: "", role: "", description: "" };

/**
 * Setup step 2: build the cast. New characters are saved to the movie right away.
 * Everything stays editable on the Characters step.
 */
export function SetupCharacters({ movie, characters, onChanged }: { movie: Movie; characters: Character[]; onChanged: () => Promise<void> }) {
	const [form, setForm] = useDraft<NewCharacter>(`${movie.id}:setup-character`);
	const value = form ?? EMPTY;
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

	const have = new Set(characters.map((c) => c.name.trim().toLowerCase()));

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
		</div>
	);
}
