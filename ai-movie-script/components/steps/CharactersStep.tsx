"use client";

import { useCallback, useEffect, useState } from "react";
import { FiEdit3, FiPlus, FiTrash2, FiZap, FiX } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { Character, CreateCharacterInput } from "../../types/character";
import { CharacterProposalItem, CharactersProposal } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { characterService } from "../../services/characterService";
import { errorMessage, useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";

/** The fields shown to writers. "Motivation" is stored in the character's `goals`. */
const CHARACTER_FIELDS: Array<{ key: keyof CreateCharacterInput; label: string; multiline?: boolean }> = [
	{ key: "role", label: "Role" },
	{ key: "age", label: "Age" },
	{ key: "personality", label: "Personality", multiline: true },
	{ key: "background", label: "Background", multiline: true },
	{ key: "goals", label: "Motivation", multiline: true },
	{ key: "description", label: "Description", multiline: true },
];

const EMPTY: CreateCharacterInput = { name: "", role: "", age: "", personality: "", background: "", goals: "", description: "" };

function CharacterFields({
	value,
	onChange,
	compact,
}: {
	value: CreateCharacterInput | CharacterProposalItem;
	onChange: (patch: Partial<CreateCharacterInput>) => void;
	compact?: boolean;
}) {
	return (
		<div className="ff-stack" style={{ gap: 10 }}>
			<label className="ff-field">
				<span className="ff-label">Name</span>
				<input className="ff-input" value={value.name ?? ""} onChange={(e) => onChange({ name: e.target.value })} />
			</label>
			<div className="ff-grid-2">
				{CHARACTER_FIELDS.slice(0, 2).map((f) => (
					<label key={f.key} className="ff-field">
						<span className="ff-label">{f.label}</span>
						<input className="ff-input" value={(value[f.key as keyof typeof value] as string) ?? ""} onChange={(e) => onChange({ [f.key]: e.target.value })} />
					</label>
				))}
			</div>
			{CHARACTER_FIELDS.slice(2).map((f) => (
				<label key={f.key} className="ff-field">
					<span className="ff-label">{f.label}</span>
					<textarea
						className="ff-textarea"
						rows={compact ? 2 : 3}
						value={(value[f.key as keyof typeof value] as string) ?? ""}
						onChange={(e) => onChange({ [f.key]: e.target.value })}
					/>
				</label>
			))}
		</div>
	);
}

function toInput(c: Character | CreateCharacterInput): CreateCharacterInput {
	return {
		name: c.name,
		role: c.role ?? "",
		age: c.age ?? "",
		personality: c.personality ?? "",
		background: c.background ?? "",
		goals: c.goals ?? "",
		description: c.description ?? "",
	};
}

export function CharactersStep({ movie, reload }: { movie: Movie; reload: () => Promise<void> }) {
	const characters = movie.characters ?? [];
	const existingNames = new Set(characters.map((c) => c.name.trim().toLowerCase()));
	const [message, setMessage] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editForm, setEditForm] = useState<CreateCharacterInput>(EMPTY);
	const [adding, setAdding] = useState(false);
	const [addForm, setAddForm] = useState<CreateCharacterInput>(EMPTY);
	const [busy, setBusy] = useState(false);
	const [toDelete, setToDelete] = useState<Character | null>(null);
	const [count, setCount] = useState(4);

	const generate = useCallback(() => aiService.generateCharacters(movie.id, { count }), [movie.id, count]);
	const proposal = useProposal<CharactersProposal>({
		generate,
		onApplied: async (result) => {
			const skipped = result.summary?.skippedDuplicates ?? [];
			setMessage({
				type: "success",
				text: `Added ${result.summary?.created ?? 0} character(s).${skipped.length ? ` Skipped existing names: ${skipped.join(", ")}.` : ""}`,
			});
			await reload();
		},
	});

	useEffect(() => {
		aiService
			.listPending(movie.id)
			.then((items) => {
				const pending = items.find((p) => p.generationType === "CHARACTER_GENERATION");
				if (pending && !proposal.proposalId) proposal.load(pending.id, pending.parsedOutput as CharactersProposal);
			})
			.catch(() => undefined);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [movie.id]);

	const run = async (action: () => Promise<unknown>, success: string) => {
		setBusy(true);
		setMessage(null);
		try {
			await action();
			await reload();
			setMessage({ type: "success", text: success });
			return true;
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
			return false;
		} finally {
			setBusy(false);
		}
	};

	const saveEdit = async (id: string) => {
		if (!editForm.name.trim()) return setMessage({ type: "error", text: "A character needs a name." });
		if (await run(() => characterService.updateCharacter(id, { ...editForm, name: editForm.name.trim() }), "Character saved.")) {
			setEditingId(null);
		}
	};

	const saveNew = async () => {
		if (!addForm.name.trim()) return setMessage({ type: "error", text: "A character needs a name." });
		if (await run(() => characterService.createCharacter(movie.id, { ...addForm, name: addForm.name.trim() }), "Character added.")) {
			setAdding(false);
			setAddForm(EMPTY);
		}
	};

	const draft = proposal.draft;
	const updateDraftItem = (index: number, patch: Partial<CharacterProposalItem>) => {
		if (!draft) return;
		proposal.setDraft({ characters: draft.characters.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
	};
	const removeDraftItem = (index: number) => {
		if (!draft) return;
		proposal.setDraft({ characters: draft.characters.filter((_, i) => i !== index) });
	};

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
			{!movie.workflow?.story && <Notice type="info">Tip: accept a story in Step 2 first so characters fit it.</Notice>}

			<div className="ff-row">
				<button type="button" className="ff-btn ff-btn-primary" onClick={proposal.generate} disabled={proposal.isBusy}>
					<FiZap /> {characters.length ? "Suggest more characters" : "Generate characters with AI"}
				</button>
				<label className="ff-row ff-small ff-muted" style={{ gap: 6 }}>
					How many
					<select className="ff-select" style={{ width: 70 }} value={count} onChange={(e) => setCount(Number(e.target.value))}>
						{[2, 3, 4, 5, 6].map((n) => (
							<option key={n}>{n}</option>
						))}
					</select>
				</label>
				<button type="button" className="ff-btn ff-btn-secondary" onClick={() => setAdding(true)} disabled={adding}>
					<FiPlus /> Add a character yourself
				</button>
			</div>

			{proposal.status === "generating" && <AIWorking label="Creating characters…" />}

			{draft && proposal.status !== "generating" && (
				<AIReviewPanel
					title={`${draft.characters.length} suggested character(s)`}
					description="Edit or remove any suggestion. Accepting adds them to your cast. Your existing characters are never changed, and names you already have are skipped."
					status={proposal.status}
					acceptLabel="Add to my cast"
					onAccept={() => proposal.accept({ characters: draft.characters.filter((c) => c.name.trim()) })}
					onReject={proposal.reject}
					onRegenerate={proposal.generate}
				>
					<div className="ff-char-grid">
						{draft.characters.map((c, i) => {
							const duplicate = existingNames.has(c.name.trim().toLowerCase());
							return (
								<div key={i} className="ff-card" style={{ padding: 14 }}>
									<div className="ff-row-between" style={{ marginBottom: 8 }}>
										{duplicate ? <span className="ff-badge">Already in your cast: will be skipped</span> : <span />}
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => removeDraftItem(i)} aria-label={`Remove ${c.name}`}>
											<FiX /> Remove
										</button>
									</div>
									<CharacterFields compact value={c} onChange={(patch) => updateDraftItem(i, patch as Partial<CharacterProposalItem>)} />
								</div>
							);
						})}
					</div>
				</AIReviewPanel>
			)}

			{adding && (
				<div className="ff-card ff-stack">
					<h3 className="ff-h3">New character</h3>
					<CharacterFields value={addForm} onChange={(patch) => setAddForm({ ...addForm, ...patch })} />
					<div className="ff-row">
						<button type="button" className="ff-btn ff-btn-primary" onClick={saveNew} disabled={busy}>
							{busy && <span className="ff-spinner" />}
							Add character
						</button>
						<button type="button" className="ff-btn ff-btn-ghost" onClick={() => setAdding(false)}>
							Cancel
						</button>
					</div>
				</div>
			)}

			{characters.length === 0 && !draft && !adding ? (
				<div className="ff-empty">
					<strong>No characters yet</strong>
					Generate a cast with AI, or add characters yourself.
				</div>
			) : (
				<div className="ff-char-grid">
					{characters.map((c) =>
						editingId === c.id ? (
							<div key={c.id} className="ff-card ff-stack">
								<CharacterFields value={editForm} onChange={(patch) => setEditForm({ ...editForm, ...patch })} />
								<div className="ff-row">
									<button type="button" className="ff-btn ff-btn-primary ff-btn-sm" onClick={() => saveEdit(c.id)} disabled={busy}>
										Save
									</button>
									<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setEditingId(null)}>
										Cancel
									</button>
								</div>
							</div>
						) : (
							<article key={c.id} className="ff-card">
								<div className="ff-row-between">
									<h3 className="ff-h3">{c.name}</h3>
									<div className="ff-row" style={{ gap: 4 }}>
										<button
											type="button"
											className="ff-btn ff-btn-ghost ff-btn-sm"
											onClick={() => {
												setEditingId(c.id);
												setEditForm(toInput(c));
											}}
											aria-label={`Edit ${c.name}`}
										>
											<FiEdit3 />
										</button>
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setToDelete(c)} aria-label={`Remove ${c.name}`}>
											<FiTrash2 />
										</button>
									</div>
								</div>
								<dl className="ff-dl">
									{CHARACTER_FIELDS.map((f) => {
										const value = c[f.key as keyof Character] as string | null;
										return value ? (
											<div key={f.key} style={{ display: "contents" }}>
												<dt>{f.label}</dt>
												<dd>{value}</dd>
											</div>
										) : null;
									})}
								</dl>
							</article>
						)
					)}
				</div>
			)}

			<ConfirmDialog
				isOpen={!!proposal.confirmation}
				title="Confirm"
				busy={proposal.status === "applying"}
				onConfirm={proposal.confirmAccept}
				onCancel={proposal.cancelConfirmation}
			>
				{proposal.confirmation?.message}
			</ConfirmDialog>

			<ConfirmDialog
				isOpen={!!toDelete}
				title={`Remove ${toDelete?.name}?`}
				confirmLabel="Remove character"
				danger
				busy={busy}
				onConfirm={async () => {
					if (toDelete && (await run(() => characterService.deleteCharacter(toDelete.id), `${toDelete.name} removed.`))) setToDelete(null);
				}}
				onCancel={() => setToDelete(null)}
			>
				This removes the character profile. Screenplay text that mentions them is not changed.
			</ConfirmDialog>
		</div>
	);
}
