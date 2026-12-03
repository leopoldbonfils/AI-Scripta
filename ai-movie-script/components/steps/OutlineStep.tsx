"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FiArrowDown, FiArrowUp, FiEdit3, FiPlus, FiTrash2, FiZap, FiX } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { Scene, StoryAct } from "../../types/screenplay";
import { OutlineProposal } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { screenplayService } from "../../services/screenplayService";
import { errorMessage, useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Notice } from "../ui/Notice";
import { TIMES_OF_DAY } from "../../lib/workflowOptions";

type SceneForm = {
	title: string;
	location: string;
	timeOfDay: string;
	description: string;
	characters: string;
	actId: string;
};

function sceneToForm(s: Scene): SceneForm {
	return {
		title: s.title,
		location: s.location ?? "",
		timeOfDay: s.timeOfDay ?? "",
		description: s.description ?? "",
		characters: (s.characters ?? []).join(", "),
		actId: s.actId ?? "",
	};
}

const splitNames = (value: string) =>
	value
		.split(",")
		.map((n) => n.trim())
		.filter(Boolean);

function SceneFields({ value, onChange, acts }: { value: SceneForm; onChange: (patch: Partial<SceneForm>) => void; acts: StoryAct[] }) {
	return (
		<div className="ff-stack" style={{ gap: 10 }}>
			<label className="ff-field">
				<span className="ff-label">Scene title</span>
				<input className="ff-input" value={value.title} onChange={(e) => onChange({ title: e.target.value })} />
			</label>
			<div className="ff-grid-2">
				<label className="ff-field">
					<span className="ff-label">Location</span>
					<input className="ff-input" value={value.location} onChange={(e) => onChange({ location: e.target.value })} placeholder="e.g. INT. KITCHEN" />
				</label>
				<label className="ff-field">
					<span className="ff-label">Time of day</span>
					<select className="ff-select" value={value.timeOfDay} onChange={(e) => onChange({ timeOfDay: e.target.value })}>
						<option value="">Not set</option>
						{[...new Set([...TIMES_OF_DAY, ...(value.timeOfDay ? [value.timeOfDay] : [])])].map((t) => (
							<option key={t}>{t}</option>
						))}
					</select>
				</label>
			</div>
			<label className="ff-field">
				<span className="ff-label">What happens</span>
				<textarea className="ff-textarea" rows={3} value={value.description} onChange={(e) => onChange({ description: e.target.value })} />
			</label>
			<div className="ff-grid-2">
				<label className="ff-field">
					<span className="ff-label">Characters in this scene</span>
					<input className="ff-input" value={value.characters} onChange={(e) => onChange({ characters: e.target.value })} placeholder="Names, separated by commas" />
				</label>
				<label className="ff-field">
					<span className="ff-label">Act</span>
					<select className="ff-select" value={value.actId} onChange={(e) => onChange({ actId: e.target.value })}>
						<option value="">No act</option>
						{acts.map((a) => (
							<option key={a.id} value={a.id}>
								{a.title}
							</option>
						))}
					</select>
				</label>
			</div>
		</div>
	);
}

export function OutlineStep({ movie, reload }: { movie: Movie; reload: () => Promise<void> }) {
	const acts = useMemo(() => [...(movie.acts ?? [])].sort((a, b) => a.actNumber - b.actNumber), [movie.acts]);
	const scenes = useMemo(() => [...(movie.scenes ?? [])].sort((a, b) => a.sceneNumber - b.sceneNumber), [movie.scenes]);
	const writtenCount = scenes.filter((s) => s.content?.trim()).length;

	const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
	const [busy, setBusy] = useState(false);
	const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
	const [sceneForm, setSceneForm] = useState<SceneForm | null>(null);
	const [addingToAct, setAddingToAct] = useState<string | null>(null);
	const [editingActId, setEditingActId] = useState<string | null>(null);
	const [actForm, setActForm] = useState({ title: "", description: "" });
	const [sceneToDelete, setSceneToDelete] = useState<Scene | null>(null);

	const generate = useCallback(() => aiService.generateOutline(movie.id), [movie.id]);
	const proposal = useProposal<OutlineProposal>({
		generate,
		onApplied: async (result) => {
			const backedUp = result.summary?.backedUpWrittenScenes ?? 0;
			setMessage({
				type: "success",
				text: `Outline accepted: ${result.summary?.scenes ?? 0} scenes.${backedUp ? ` The text of ${backedUp} previously written scene(s) was saved in version history (Screenplay step).` : ""}`,
			});
			await reload();
		},
	});

	useEffect(() => {
		aiService
			.listPending(movie.id)
			.then((items) => {
				const pending = items.find((p) => p.generationType === "OUTLINE_GENERATION");
				if (pending && !proposal.proposalId) proposal.load(pending.id, pending.parsedOutput as OutlineProposal);
			})
			.catch(() => undefined);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [movie.id]);

	const run = async (action: () => Promise<unknown>, success?: string) => {
		setBusy(true);
		setMessage(null);
		try {
			await action();
			await reload();
			if (success) setMessage({ type: "success", text: success });
			return true;
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
			return false;
		} finally {
			setBusy(false);
		}
	};

	const formToInput = (f: SceneForm) => ({
		title: f.title.trim(),
		location: f.location.trim() || undefined,
		timeOfDay: f.timeOfDay || undefined,
		description: f.description.trim() || undefined,
		characters: splitNames(f.characters),
		actId: f.actId || null,
	});

	const saveScene = async (scene: Scene) => {
		if (!sceneForm?.title.trim()) return setMessage({ type: "error", text: "A scene needs a title." });
		const movedTo = sceneForm.actId !== (scene.actId ?? "") ? (acts.find((a) => a.id === sceneForm.actId)?.title ?? "Scenes without an act") : null;
		const success = movedTo ? `Scene moved to ${movedTo}.` : "Scene saved.";
		if (await run(() => screenplayService.updateScene(scene.id, formToInput(sceneForm)), success)) setEditingSceneId(null);
	};

	const addScene = async () => {
		if (!sceneForm?.title.trim()) return setMessage({ type: "error", text: "A scene needs a title." });
		// New scenes go at the end of their act (or the end of the film).
		const actScenes = scenes.filter((s) => (s.actId ?? "") === sceneForm.actId);
		const insertAfter = actScenes.length ? actScenes[actScenes.length - 1]!.sceneNumber : scenes.length;
		const ok = await run(async () => {
			const created = await screenplayService.createScene(movie.id, { ...formToInput(sceneForm), sceneNumber: scenes.length + 1 });
			const order = scenes.map((s) => s.id);
			order.splice(insertAfter, 0, created.id);
			await screenplayService.reorderScenes(movie.id, order);
		}, "Scene added.");
		if (ok) setAddingToAct(null);
	};

	// Up/down swaps with the neighbouring scene in the same act; the Act field moves a scene between acts.
	const move = (scene: Scene, groupScenes: Scene[], direction: -1 | 1) => {
		const neighbour = groupScenes[groupScenes.findIndex((s) => s.id === scene.id) + direction];
		if (!neighbour) return;
		const order = scenes.map((s) => s.id);
		const i = order.indexOf(scene.id);
		const j = order.indexOf(neighbour.id);
		[order[i], order[j]] = [order[j]!, order[i]!];
		void run(() => screenplayService.reorderScenes(movie.id, order));
	};

	const addAct = () =>
		run(
			() => screenplayService.createAct(movie.id, { actNumber: (acts[acts.length - 1]?.actNumber ?? 0) + 1, title: `Act ${acts.length + 1}` }),
			"Act added."
		);

	const saveAct = async (actId: string) => {
		if (!actForm.title.trim()) return setMessage({ type: "error", text: "An act needs a title." });
		if (await run(() => screenplayService.updateAct(actId, { title: actForm.title.trim(), description: actForm.description.trim() || undefined }), "Act saved.")) {
			setEditingActId(null);
		}
	};

	const groups: Array<{ act: StoryAct | null; scenes: Scene[] }> = [
		...acts.map((act) => ({ act, scenes: scenes.filter((s) => s.actId === act.id) })),
		...(scenes.some((s) => !s.actId || !acts.some((a) => a.id === s.actId))
			? [{ act: null, scenes: scenes.filter((s) => !s.actId || !acts.some((a) => a.id === s.actId)) }]
			: []),
	];

	const draft = proposal.draft;
	const updateDraftScene = (ai: number, si: number, patch: Record<string, unknown>) => {
		if (!draft) return;
		proposal.setDraft({
			acts: draft.acts.map((a, i) => (i !== ai ? a : { ...a, scenes: a.scenes.map((s, j) => (j === si ? { ...s, ...patch } : s)) })),
		});
	};
	const removeDraftScene = (ai: number, si: number) => {
		if (!draft) return;
		proposal.setDraft({ acts: draft.acts.map((a, i) => (i !== ai ? a : { ...a, scenes: a.scenes.filter((_, j) => j !== si) })) });
	};

	const newSceneForm = (actId: string): SceneForm => ({ title: "", location: "", timeOfDay: "", description: "", characters: "", actId });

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
			{!movie.workflow?.characters && <Notice type="info">Tip: create characters in Step 3 first so scenes can use them.</Notice>}

			<div className="ff-row">
				<button type="button" className="ff-btn ff-btn-primary" onClick={proposal.generate} disabled={proposal.isBusy}>
					<FiZap /> {scenes.length ? "Generate a new outline with AI" : "Generate outline with AI"}
				</button>
				<button type="button" className="ff-btn ff-btn-secondary" onClick={addAct} disabled={busy}>
					<FiPlus /> Add act
				</button>
			</div>

			{proposal.status === "generating" && <AIWorking label="Building your outline…" />}

			{draft && proposal.status !== "generating" && (
				<AIReviewPanel
					title="Outline"
					description={
						scenes.length
							? "Accepting replaces your current outline. You will be asked to confirm, and any written scene text is saved in version history first."
							: "Edit titles and descriptions, or remove scenes you do not want. Nothing is saved until you accept."
					}
					status={proposal.status}
					acceptLabel="Accept outline"
					onAccept={() => proposal.accept(draft)}
					onReject={proposal.reject}
					onRegenerate={proposal.generate}
				>
					{draft.acts.map((act, ai) => (
						<div key={ai} className="ff-act">
							<div className="ff-act-head">
								<strong>{act.title}</strong>
								{act.description && <div className="ff-small ff-muted">{act.description}</div>}
							</div>
							{act.scenes.map((s, si) => (
								<div key={si} className="ff-scene-row">
									<span className="ff-scene-num">{si + 1}</span>
									<div className="ff-stack" style={{ gap: 6 }}>
										<input className="ff-input" value={s.title} onChange={(e) => updateDraftScene(ai, si, { title: e.target.value })} aria-label="Scene title" />
										<textarea className="ff-textarea" rows={2} value={s.description ?? ""} onChange={(e) => updateDraftScene(ai, si, { description: e.target.value })} aria-label="Scene description" />
										<span className="ff-small ff-muted">
											{[s.location, s.timeOfDay].filter(Boolean).join(" · ")}
											{s.characters?.length ? ` · ${s.characters.join(", ")}` : ""}
										</span>
									</div>
									<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => removeDraftScene(ai, si)} aria-label="Remove scene">
										<FiX />
									</button>
								</div>
							))}
						</div>
					))}
				</AIReviewPanel>
			)}

			{scenes.length === 0 && acts.length === 0 && !draft ? (
				<div className="ff-empty">
					<strong>No outline yet</strong>
					Generate one with AI, or add an act and build your scenes yourself.
				</div>
			) : (
				groups.map(({ act, scenes: groupScenes }) => (
					<section key={act?.id ?? "unassigned"} className="ff-act">
						<div className="ff-act-head">
							{act && editingActId === act.id ? (
								<div className="ff-stack" style={{ gap: 8 }}>
									<input className="ff-input" value={actForm.title} onChange={(e) => setActForm({ ...actForm, title: e.target.value })} aria-label="Act title" />
									<textarea className="ff-textarea" rows={2} value={actForm.description} onChange={(e) => setActForm({ ...actForm, description: e.target.value })} aria-label="Act description" />
									<div className="ff-row">
										<button type="button" className="ff-btn ff-btn-primary ff-btn-sm" onClick={() => saveAct(act.id)} disabled={busy}>
											Save act
										</button>
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setEditingActId(null)}>
											Cancel
										</button>
									</div>
								</div>
							) : (
								<div className="ff-row-between">
									<div>
										<strong>{act ? act.title : "Scenes without an act"}</strong>
										{act?.description && <div className="ff-small ff-muted">{act.description}</div>}
									</div>
									{act && (
										<div className="ff-row" style={{ gap: 4 }}>
											<button
												type="button"
												className="ff-btn ff-btn-ghost ff-btn-sm"
												onClick={() => {
													setEditingActId(act.id);
													setActForm({ title: act.title, description: act.description ?? "" });
												}}
												aria-label={`Edit ${act.title}`}
											>
												<FiEdit3 />
											</button>
											<button
												type="button"
												className="ff-btn ff-btn-ghost ff-btn-sm"
												disabled={groupScenes.length > 0 || busy}
												title={groupScenes.length ? "Move or delete this act's scenes first" : "Delete act"}
												onClick={() => run(() => screenplayService.deleteAct(act.id), "Act deleted.")}
												aria-label={`Delete ${act.title}`}
											>
												<FiTrash2 />
											</button>
										</div>
									)}
								</div>
							)}
						</div>

						{groupScenes.map((scene, index) => {
							return editingSceneId === scene.id && sceneForm ? (
								<div key={scene.id} className="ff-scene-row" style={{ gridTemplateColumns: "44px 1fr" }}>
									<span className="ff-scene-num">{scene.sceneNumber}</span>
									<div className="ff-stack">
										<SceneFields value={sceneForm} acts={acts} onChange={(patch) => setSceneForm({ ...sceneForm, ...patch })} />
										<div className="ff-row">
											<button type="button" className="ff-btn ff-btn-primary ff-btn-sm" onClick={() => saveScene(scene)} disabled={busy}>
												Save scene
											</button>
											<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setEditingSceneId(null)}>
												Cancel
											</button>
										</div>
									</div>
								</div>
							) : (
								<div key={scene.id} className="ff-scene-row">
									<span className="ff-scene-num">{scene.sceneNumber}</span>
									<div>
										<div className="ff-row" style={{ gap: 8 }}>
											<strong>{scene.title}</strong>
											{scene.content?.trim() ? <span className="ff-badge ff-badge-done">Written</span> : null}
										</div>
										<div className="ff-small ff-muted">{[scene.location, scene.timeOfDay].filter(Boolean).join(" · ")}</div>
										{scene.description && <p style={{ margin: "4px 0 0", color: "#334155" }}>{scene.description}</p>}
										{scene.characters?.length > 0 && <div className="ff-small ff-muted" style={{ marginTop: 4 }}>With: {scene.characters.join(", ")}</div>}
									</div>
									<div className="ff-row" style={{ gap: 2 }}>
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => move(scene, groupScenes, -1)} disabled={index === 0 || busy} aria-label="Move scene up">
											<FiArrowUp />
										</button>
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => move(scene, groupScenes, 1)} disabled={index === groupScenes.length - 1 || busy} aria-label="Move scene down">
											<FiArrowDown />
										</button>
										<button
											type="button"
											className="ff-btn ff-btn-ghost ff-btn-sm"
											onClick={() => {
												setEditingSceneId(scene.id);
												setSceneForm(sceneToForm(scene));
											}}
											aria-label={`Edit scene ${scene.sceneNumber}`}
										>
											<FiEdit3 />
										</button>
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setSceneToDelete(scene)} aria-label={`Delete scene ${scene.sceneNumber}`}>
											<FiTrash2 />
										</button>
									</div>
								</div>
							);
						})}

						{act && (
							<div style={{ padding: "10px 16px" }}>
								{addingToAct === act.id && sceneForm ? (
									<div className="ff-stack">
										<SceneFields value={sceneForm} acts={acts} onChange={(patch) => setSceneForm({ ...sceneForm, ...patch })} />
										<div className="ff-row">
											<button type="button" className="ff-btn ff-btn-primary ff-btn-sm" onClick={addScene} disabled={busy}>
												Add scene
											</button>
											<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setAddingToAct(null)}>
												Cancel
											</button>
										</div>
									</div>
								) : (
									<button
										type="button"
										className="ff-btn ff-btn-ghost ff-btn-sm"
										onClick={() => {
											setAddingToAct(act.id);
											setSceneForm(newSceneForm(act.id));
										}}
									>
										<FiPlus /> Add scene to {act.title}
									</button>
								)}
							</div>
						)}
					</section>
				))
			)}

			<ConfirmDialog
				isOpen={!!proposal.confirmation}
				title="Replace your outline?"
				confirmLabel={writtenCount ? "Back up and replace" : "Replace outline"}
				busy={proposal.status === "applying"}
				onConfirm={proposal.confirmAccept}
				onCancel={proposal.cancelConfirmation}
			>
				<p style={{ marginTop: 0 }}>{proposal.confirmation?.message}</p>
				{writtenCount > 0 && (
					<p style={{ marginBottom: 0 }}>
						The new outline starts with empty scenes. You can restore the backed-up text from <strong>Version history</strong> on
						the Screenplay step at any time.
					</p>
				)}
			</ConfirmDialog>

			<ConfirmDialog
				isOpen={!!sceneToDelete}
				title={`Delete scene ${sceneToDelete?.sceneNumber}?`}
				confirmLabel="Delete scene"
				danger
				busy={busy}
				onConfirm={async () => {
					if (sceneToDelete && (await run(() => screenplayService.deleteScene(sceneToDelete.id), "Scene deleted."))) setSceneToDelete(null);
				}}
				onCancel={() => setSceneToDelete(null)}
			>
				{sceneToDelete?.content?.trim()
					? "This scene already has screenplay text. Its text is saved in version history first, so you can restore it from the Screenplay step."
					: "This removes the scene from your outline."}
			</ConfirmDialog>
		</div>
	);
}
