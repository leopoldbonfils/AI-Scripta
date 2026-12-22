"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiClock, FiEdit3, FiList, FiSave, FiStopCircle, FiZap } from "react-icons/fi";
import { Scene, ScreenplayVersion } from "../../types/screenplay";
import { PendingProposal, SceneImprovementAction, SceneProposal, ScreenplayWritingJob } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { screenplayService } from "../../services/screenplayService";
import { screenplayWriterService } from "../../services/screenplayWriterService";
import { filledChanged, textRules, useAutosave } from "../../hooks/useAutosave";
import { errorMessage, useProposal } from "../../hooks/useProposal";
import { AIReviewPanel, AIWorking } from "../ai/AIReviewPanel";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Modal } from "../ui/Modal";
import { Notice } from "../ui/Notice";
import { SaveStatus } from "../ui/SaveStatus";
import { StepContext } from "../movie/MovieWorkspace";
import { useAssistantFocus } from "../movie/WorkspaceContext";
import { AutoTextarea } from "../ui/AutoTextarea";

const IMPROVE_OPTIONS: Array<{ action: SceneImprovementAction; label: string; hint: string }> = [
	{ action: "REWRITE", label: "Rewrite", hint: "A fresh version of the same scene" },
	{ action: "IMPROVE_DIALOGUE", label: "Improve dialogue", hint: "Sharper, more natural lines" },
	{ action: "EXPAND", label: "Expand", hint: "More detail and atmosphere" },
	{ action: "SHORTEN", label: "Shorten", hint: "Tighter, keeps every key beat" },
	{ action: "POLISH", label: "Polish", hint: "Light fixes, keeps your voice" },
];

/**
 * Screenplay elements the writer can insert at the cursor. With text selected, the selection
 * becomes that element (headings, character names and transitions in capitals).
 */
const SCRIPT_ELEMENTS: Array<{ label: string; sample: string; block: boolean; upper?: boolean; hint: string }> = [
	{ label: "Scene heading", sample: "INT. LOCATION - DAY", block: true, upper: true, hint: "Where and when: INT./EXT. PLACE - DAY/NIGHT" },
	{ label: "Action", sample: "Describe what we see.", block: true, hint: "What happens on screen, in present tense" },
	{ label: "Character", sample: "CHARACTER", block: true, upper: true, hint: "The name of who speaks next" },
	{ label: "Parenthetical", sample: "(quietly)", block: false, hint: "How a line is said" },
	{ label: "Dialogue", sample: "What they say.", block: false, hint: "The spoken line, under the character name" },
	{ label: "Transition", sample: "CUT TO:", block: true, upper: true, hint: "e.g. CUT TO:, FADE OUT." },
];

type SceneKind = "SCENE_GENERATION" | "SCENE_IMPROVEMENT";

const onlySceneProposals = (items: PendingProposal[]) =>
	items.filter((p) => p.generationType === "SCENE_GENERATION" || p.generationType === "SCENE_IMPROVEMENT") as PendingProposal<SceneProposal>[];
const ACTIVE_JOB = ["RUNNING", "QUEUED"];

type SceneText = { content: string };
const validateText = textRules<SceneText>({ content: { label: "The scene", max: 200000 } });

export function ScreenplayStep({ movie, reload, patchMovie }: StepContext) {
	const scenes = useMemo(() => [...(movie.scenes ?? [])].sort((a, b) => a.sceneNumber - b.sceneNumber), [movie.scenes]);
	const acts = useMemo(() => [...(movie.acts ?? [])].sort((a, b) => a.actNumber - b.actNumber), [movie.acts]);

	const [selectedId, setSelectedId] = useState<string | null>(scenes[0]?.id ?? null);
	const selected = scenes.find((s) => s.id === selectedId) ?? null;
	const [message, setMessage] = useState<{ type: "success" | "error" | "info" | "warning"; text: string } | null>(null);
	const [instructions, setInstructions] = useState("");
	const [menuOpen, setMenuOpen] = useState(false);
	const [listOpen, setListOpen] = useState(true);
	const scriptRef = useRef<HTMLTextAreaElement>(null);
	// Scripta AI answers about the scene that is open here.
	useAssistantFocus(selected?.id);

	const [pending, setPending] = useState<PendingProposal<SceneProposal>[]>([]);
	const [kind, setKind] = useState<SceneKind>("SCENE_GENERATION");
	const request = useRef<() => ReturnType<typeof aiService.generateScene>>(() => Promise.reject(new Error("No request")));

	const [mainId, setMainId] = useState<string | null>(null);
	const [legacyContent, setLegacyContent] = useState<string | null>(null);
	const [showLegacy, setShowLegacy] = useState(false);

	const [job, setJob] = useState<ScreenplayWritingJob | null>(null);
	const [jobInstructions, setJobInstructions] = useState("");
	const [jobBusy, setJobBusy] = useState(false);

	const [versionsOpen, setVersionsOpen] = useState(false);
	const [versions, setVersions] = useState<ScreenplayVersion[]>([]);
	const [viewVersion, setViewVersion] = useState<ScreenplayVersion | null>(null);
	const [restoreTarget, setRestoreTarget] = useState<ScreenplayVersion | null>(null);
	const [versionSummary, setVersionSummary] = useState("");
	const [versionBusy, setVersionBusy] = useState(false);

	const pendingByScene = useMemo(() => {
		const map = new Map<string, PendingProposal<SceneProposal>>();
		for (const p of pending) if (p.parsedOutput?.sceneId && !map.has(p.parsedOutput.sceneId)) map.set(p.parsedOutput.sceneId, p);
		return map;
	}, [pending]);

	const refreshPending = useCallback(async () => {
		try {
			setPending(onlySceneProposals(await aiService.listPending(movie.id)));
		} catch {
			/* non-blocking */
		}
	}, [movie.id]);

	const refreshMain = useCallback(async () => {
		try {
			const res = await screenplayService.getMainScreenplay(movie.id);
			setMainId(res.screenplay?.id ?? null);
			setLegacyContent(res.legacyContent);
		} catch {
			/* non-blocking */
		}
	}, [movie.id]);

	// One entry per scene: switching scenes saves the previous one at once.
	const editedId = selected?.id ?? "";
	const autosave = useAutosave<SceneText, Scene>(
		`${movie.id}:scene-text:${editedId}`,
		selected,
		{
			read: (s) => ({ content: s.content ?? "" }),
			save: (changes, base) => screenplayService.updateScene(editedId, { ...changes, base }),
			validate: validateText,
			onSaved: (saved, changes, previous) => {
				patchMovie((m) => ({ ...m, scenes: m.scenes?.map((s) => (s.id === saved.id ? { ...s, ...saved } : s)) }));
				// First text, or all text removed: progress and version history change too.
				if (filledChanged(changes, previous, ["content"])) void Promise.all([reload(), refreshMain()]);
			},
		},
		{ content: "" }
	);
	const text = autosave.value.content;

	const proposal = useProposal<SceneProposal>({
		generate: () => request.current(),
		onApplied: async () => {
			setMessage({ type: "success", text: "Scene updated." });
			await Promise.all([reload(), refreshPending(), refreshMain()]);
		},
	});

	// Load pending drafts, the main screenplay, and any running "write all" job.
	useEffect(() => {
		aiService
			.listPending(movie.id)
			.then((items) => setPending(onlySceneProposals(items)))
			.catch(() => undefined);
		screenplayService
			.getMainScreenplay(movie.id)
			.then((res) => {
				setMainId(res.screenplay?.id ?? null);
				setLegacyContent(res.legacyContent);
			})
			.catch(() => undefined);
		screenplayWriterService
			.getLatest(movie.id)
			.then(setJob)
			.catch(() => undefined);
	}, [movie.id]);

	// Show the selected scene's waiting AI draft (if any) in the review panel.
	const selectedPending = selectedId ? pendingByScene.get(selectedId) : undefined;
	const proposalKey = `${selectedId}|${selectedPending?.id ?? ""}`;
	const [syncedProposalKey, setSyncedProposalKey] = useState<string | null>(null);
	if (proposalKey !== syncedProposalKey && proposal.status === "idle") {
		setSyncedProposalKey(proposalKey);
		if (selectedPending) {
			if (selectedPending.id !== proposal.proposalId) {
				setKind(selectedPending.generationType as SceneKind);
				proposal.load(selectedPending.id, selectedPending.parsedOutput);
			}
		} else if (proposal.proposalId) {
			proposal.clear();
		}
	}

	// Poll the "write all" job while it runs.
	useEffect(() => {
		if (!job || !ACTIVE_JOB.includes(job.status)) return;
		const timer = setInterval(async () => {
			try {
				const latest = await screenplayWriterService.getLatest(movie.id);
				setJob(latest);
				await refreshPending();
				if (latest && !ACTIVE_JOB.includes(latest.status)) await reload();
			} catch {
				/* keep polling */
			}
		}, 2500);
		return () => clearInterval(timer);
	}, [job, movie.id, refreshPending, reload]);

	const selectScene = (id: string) => setSelectedId(id);

	/** Versions are made from the saved text, so the latest typing has to be in it. */
	const saveTextFirst = async () => {
		if (!(await autosave.flush())) throw new Error("Your latest text is not saved yet. Please try again when it is.");
	};

	const writeScene = () => {
		if (!selected) return;
		setKind("SCENE_GENERATION");
		const sceneId = selected.id;
		const extra = instructions.trim() || undefined;
		request.current = () => aiService.generateScene(movie.id, { sceneId, instructions: extra });
		void proposal.generate().then(refreshPending);
	};

	const improve = (action: SceneImprovementAction) => {
		if (!selected) return;
		setMenuOpen(false);
		setKind("SCENE_IMPROVEMENT");
		const sceneId = selected.id;
		const current = text;
		const extra = instructions.trim() || undefined;
		request.current = () => aiService.improveScene(movie.id, { sceneId, sceneContent: current, action, instructions: extra });
		void proposal.generate().then(refreshPending);
	};

	const insertElement = (element: (typeof SCRIPT_ELEMENTS)[number]) => {
		const area = scriptRef.current;
		if (!area) return;
		const start = area.selectionStart;
		const end = area.selectionEnd;
		const before = text.slice(0, start);
		const picked = text.slice(start, end).trim();
		let body = picked || element.sample;
		if (element.upper) body = body.toUpperCase();
		let prefix = "";
		if (before.length) {
			if (element.block) prefix = before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
			else prefix = before.endsWith("\n") ? "" : "\n";
		}
		autosave.set({ content: before + prefix + body + text.slice(end) });
		const from = before.length + prefix.length;
		// Select the inserted text so the writer can type over the example straight away.
		requestAnimationFrame(() => {
			area.focus();
			area.setSelectionRange(from, from + body.length);
		});
	};

	const acceptDraft = () => {
		if (!proposal.draft) return;
		// An improvement preview shows exactly what it replaces, so accepting it is the confirmation.
		void proposal.accept({ content: proposal.draft.content }, kind === "SCENE_IMPROVEMENT");
	};

	const discardDraft = async () => {
		await proposal.reject();
		await refreshPending();
	};

	const startJob = async () => {
		setJobBusy(true);
		setMessage(null);
		try {
			const res = await screenplayWriterService.start(movie.id, jobInstructions);
			setJob(res.job);
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setJobBusy(false);
		}
	};

	const stopJob = async () => {
		if (!job) return;
		setJobBusy(true);
		try {
			setJob(await screenplayWriterService.cancel(movie.id, job.id));
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setJobBusy(false);
		}
	};

	const openVersions = async () => {
		setVersionsOpen(true);
		if (!mainId) return;
		try {
			setVersions(await screenplayService.getVersions(mainId));
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		}
	};

	const saveVersion = async () => {
		if (!mainId) return;
		setVersionBusy(true);
		try {
			await saveTextFirst();
			await screenplayService.saveVersion(mainId, versionSummary.trim() || undefined);
			setVersionSummary("");
			setVersions(await screenplayService.getVersions(mainId));
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setVersionBusy(false);
		}
	};

	const restore = async () => {
		if (!mainId || !restoreTarget) return;
		setVersionBusy(true);
		try {
			await saveTextFirst();
			const res = await screenplayService.restoreVersion(mainId, restoreTarget.id);
			setRestoreTarget(null);
			setVersionsOpen(false);
			await Promise.all([reload(), refreshMain()]);
			setMessage({
				type: res.missingScenes.length ? "warning" : "success",
				text: `Restored version ${res.restoredFromVersion} (${res.restoredScenes} scene(s) changed). Your previous text was saved as a new version.${
					res.missingScenes.length ? ` These scenes no longer exist, so their text was not restored: ${res.missingScenes.join("; ")}. You can still view and copy it in Version history.` : ""
				}`,
			});
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err) });
		} finally {
			setVersionBusy(false);
		}
	};

	if (scenes.length === 0) {
		return (
			<div className="ff-stack">
				{legacyContent && <Notice type="info">This movie has screenplay text from before scene-by-scene editing. Create an outline to continue; your text is kept.</Notice>}
				<div className="ff-empty">
					<strong>Your outline has no scenes yet</strong>
					The screenplay is written scene by scene. Create your outline first.
					<div style={{ marginTop: 14 }}>
						<Link href={`/movies/${movie.id}/outline`} className="ff-btn ff-btn-primary">
							Go to Outline
						</Link>
					</div>
				</div>
			</div>
		);
	}

	const written = scenes.filter((s) => s.content?.trim()).length;
	const remaining = scenes.filter((s) => !s.content?.trim() && !pendingByScene.has(s.id)).length;
	const jobRunning = !!job && ACTIVE_JOB.includes(job.status);
	const nextDraftScene = scenes.find((s) => pendingByScene.has(s.id));
	const draft = proposal.draft;
	const sceneLabel = (s: Scene) => `${s.sceneNumber}. ${s.title}`;

	return (
		<div className="ff-stack">
			{message && (
				<Notice type={message.type} onDismiss={() => setMessage(null)}>
					{message.text}
				</Notice>
			)}
			{legacyContent && (
				<Notice type="info">
					This movie has screenplay text written before scene-by-scene editing. It is kept, and it is saved to version history
					the first time a scene is saved.{" "}
					<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setShowLegacy(true)}>
						View it
					</button>
				</Notice>
			)}

			{/* Write entire screenplay */}
			<div className="ff-card ff-stack" style={{ gap: 12 }}>
				<div className="ff-row-between">
					<div>
						<h3 className="ff-h3">
							{written} of {scenes.length} scenes written
						</h3>
						<span className="ff-small ff-muted">
							{pendingByScene.size > 0 ? `${pendingByScene.size} AI draft(s) waiting for your review. ` : ""}
							{remaining > 0 ? `${remaining} scene(s) still empty.` : "Every scene has text or a draft."}
						</span>
					</div>
					<div className="ff-row">
						{nextDraftScene && (
							<button type="button" className="ff-btn ff-btn-secondary" onClick={() => selectScene(nextDraftScene.id)}>
								Review next draft
							</button>
						)}
						<button type="button" className="ff-btn ff-btn-secondary" onClick={openVersions}>
							<FiClock /> Version history
						</button>
					</div>
				</div>
				<div className="ff-progress" aria-hidden>
					<span style={{ width: `${Math.round((written / scenes.length) * 100)}%` }} />
				</div>

				{jobRunning ? (
					<div className="ff-stack" style={{ gap: 8 }}>
						<div className="ff-row-between">
							<span className="ff-row">
								<span className="ff-spinner" />
								{job!.currentStage} ({job!.completedScenes + job!.failedScenes} of {job!.totalScenes})
							</span>
							<button type="button" className="ff-btn ff-btn-danger ff-btn-sm" onClick={stopJob} disabled={jobBusy}>
								<FiStopCircle /> Stop
							</button>
						</div>
						<div className="ff-progress">
							<span style={{ width: `${job!.progressPercent}%` }} />
						</div>
						<span className="ff-small ff-muted">Drafted scenes appear in the list as they finish. Nothing is added to your screenplay until you accept it.</span>
					</div>
				) : (
					remaining > 0 && (
						<div className="ff-row">
							<input
								className="ff-input"
								style={{ flex: "1 1 260px" }}
								value={jobInstructions}
								onChange={(e) => setJobInstructions(e.target.value)}
								placeholder="Optional notes for every scene, e.g. keep dialogue short"
								aria-label="Notes for writing all scenes"
							/>
							<button type="button" className="ff-btn ff-btn-primary" onClick={startJob} disabled={jobBusy}>
								<FiZap /> Write the {remaining} empty scene(s) with AI
							</button>
						</div>
					)
				)}

				{job && job.status === "COMPLETED" && !jobRunning && <Notice type="success">{job.currentStage}. Review each draft and accept the ones you want.</Notice>}
				{job && ["PAUSED", "FAILED"].includes(job.status) && job.lastError && <Notice type="warning">{job.lastError}</Notice>}
			</div>

			<div className={`ff-editor${listOpen ? "" : " is-list-hidden"}`}>
				{/* Scene list */}
				<nav className="ff-scene-list" aria-label="Scenes" hidden={!listOpen}>
					{[...acts.map((a) => ({ id: a.id, title: a.title })), { id: "", title: "Other scenes" }].map((group) => {
						const items = scenes.filter((s) => (s.actId ?? "") === group.id || (!group.id && s.actId && !acts.some((a) => a.id === s.actId)));
						if (!items.length) return null;
						return (
							<div key={group.id || "none"}>
								<div className="ff-scene-list-act">{group.title}</div>
								{items.map((s) => (
									<button
										key={s.id}
										type="button"
										className={`ff-scene-item${s.id === selectedId ? " is-active" : ""}`}
										onClick={() => selectScene(s.id)}
										aria-current={s.id === selectedId ? "true" : undefined}
									>
										<span className="ff-scene-item-title">{sceneLabel(s)}</span>
										<span>
											{pendingByScene.has(s.id) ? (
												<span className="ff-badge ff-badge-ai">AI draft ready</span>
											) : s.content?.trim() ? (
												<span className="ff-badge ff-badge-done">Written</span>
											) : (
												<span className="ff-badge ff-badge-empty">Empty</span>
											)}
										</span>
									</button>
								))}
							</div>
						);
					})}
				</nav>

				{/* Selected scene */}
				{selected && (
					<div className="ff-stack">
						<div className="ws-scene-head">
							<div className="ff-row-between">
								<h3 className="ff-h3">Scene {sceneLabel(selected)}</h3>
								<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen}>
									<FiList /> {listOpen ? "Hide scene list" : "Show scene list"}
								</button>
							</div>
							<span className="ff-small ff-muted">
								{[selected.location, selected.timeOfDay].filter(Boolean).join(" · ")}
								{selected.characters?.length ? ` · With ${selected.characters.join(", ")}` : ""}
							</span>
							{selected.description && <p style={{ margin: 0, color: "#334155" }}>{selected.description}</p>}
						</div>

						{proposal.error && (
							<Notice type="error" onDismiss={() => proposal.setError(null)}>
								{proposal.error}
							</Notice>
						)}
						{proposal.status === "generating" && (
							<AIWorking label={kind === "SCENE_IMPROVEMENT" ? "Improving this scene…" : `Writing scene ${selected.sceneNumber}…`} />
						)}

						{draft && draft.sceneId === selected.id && proposal.status !== "generating" && (
							<AIReviewPanel
								title={kind === "SCENE_IMPROVEMENT" ? `Improved version (${IMPROVE_OPTIONS.find((o) => o.action === draft.action)?.label ?? "Improve"})` : "Drafted scene"}
								description={
									kind === "SCENE_IMPROVEMENT"
										? "Compare and edit the improved version. Accepting replaces the scene text, and the old text is saved in version history."
										: selected.content?.trim()
											? "This scene already has text. You will be asked to confirm before it is replaced, and the old text is saved in version history."
											: "Edit the draft if you like. Nothing is added to your screenplay until you accept."
								}
								status={proposal.status}
								acceptLabel={kind === "SCENE_IMPROVEMENT" ? "Use improved version" : "Accept scene"}
								onAccept={acceptDraft}
								onReject={discardDraft}
								onRegenerate={() => (kind === "SCENE_IMPROVEMENT" && draft.action ? improve(draft.action) : writeScene())}
							>
								{kind === "SCENE_IMPROVEMENT" && draft.originalContent !== undefined ? (
									<div className="ff-compare">
										<div className="ff-field">
											<span className="ff-label">Before</span>
											<pre className="ff-screenplay-text">{draft.originalContent}</pre>
										</div>
										<label className="ff-field">
											<span className="ff-label">After (editable)</span>
											<textarea
												className="ff-textarea ff-screenplay-text"
												style={{ minHeight: 420 }}
												value={draft.content}
												onChange={(e) => proposal.setDraft({ ...draft, content: e.target.value })}
											/>
										</label>
									</div>
								) : (
									<textarea
										className="ff-textarea ff-screenplay-text"
										value={draft.content}
										onChange={(e) => proposal.setDraft({ ...draft, content: e.target.value })}
										aria-label="Drafted scene text"
									/>
								)}
							</AIReviewPanel>
						)}

						<div className="ff-card ff-stack" style={{ gap: 12 }}>
							<div className="ff-row-between">
								<div className="ff-row">
									<button type="button" className="ff-btn ff-btn-primary" onClick={writeScene} disabled={proposal.isBusy}>
										<FiZap /> {selected.content?.trim() ? "Rewrite this scene with AI" : "Write this scene with AI"}
									</button>
									<div className="ff-menu">
										<button
											type="button"
											className="ff-btn ff-btn-secondary"
											onClick={() => setMenuOpen((o) => !o)}
											disabled={proposal.isBusy || !text.trim()}
											aria-haspopup="menu"
											aria-expanded={menuOpen}
											title={text.trim() ? undefined : "Write or generate the scene first"}
										>
											<FiEdit3 /> Improve with AI
										</button>
										{menuOpen && (
											<div className="ff-menu-list" role="menu">
												{IMPROVE_OPTIONS.map((o) => (
													<button key={o.action} type="button" role="menuitem" className="ff-menu-item" onClick={() => improve(o.action)}>
														{o.label}
														<small>{o.hint}</small>
													</button>
												))}
											</div>
										)}
									</div>
								</div>
								<div className="ff-row">
									<SaveStatus autosave={autosave} />
									<button type="button" className="ff-btn ff-btn-secondary" onClick={() => void autosave.flush()} disabled={!autosave.dirty || autosave.state === "saving"}>
										{autosave.state === "saving" ? <span className="ff-spinner" /> : <FiSave />} Save scene
									</button>
								</div>
							</div>
							<input
								className="ff-input"
								value={instructions}
								onChange={(e) => setInstructions(e.target.value)}
								placeholder="Optional instructions for the AI, e.g. make it funnier, end on a cliffhanger"
								aria-label="Instructions for the AI"
							/>
							<div className="ws-script-tools" role="toolbar" aria-label="Insert screenplay element">
								{SCRIPT_ELEMENTS.map((el) => (
									<button key={el.label} type="button" className="ws-script-tool" onClick={() => insertElement(el)} title={el.hint}>
										{el.label}
									</button>
								))}
							</div>
							<AutoTextarea
								ref={scriptRef}
								minRows={26}
								className="ws-script-page ff-screenplay-text"
								value={text}
								onChange={(e) => autosave.set({ content: e.target.value })}
								placeholder={`Write scene ${selected.sceneNumber} here, or use "Write this scene with AI".\n\nINT. LOCATION - DAY\n\nAction lines...\n\nCHARACTER\nDialogue...`}
								aria-label={`Screenplay text for scene ${selected.sceneNumber}`}
							/>
						</div>
					</div>
				)}
			</div>

			{/* Dialogs */}
			<ConfirmDialog
				isOpen={!!proposal.confirmation}
				title="Replace this scene's text?"
				confirmLabel="Replace scene text"
				busy={proposal.status === "applying"}
				onConfirm={proposal.confirmAccept}
				onCancel={proposal.cancelConfirmation}
			>
				{proposal.confirmation?.message}
			</ConfirmDialog>

			<Modal isOpen={versionsOpen} onClose={() => setVersionsOpen(false)} title="Version history" maxWidth="720px">
				<div className="ff-stack">
					{!mainId ? (
						<p className="ff-muted" style={{ margin: 0 }}>
							No versions yet. Versions appear once your screenplay has text.
						</p>
					) : (
						<>
							<div className="ff-row">
								<input
									className="ff-input"
									style={{ flex: 1 }}
									value={versionSummary}
									onChange={(e) => setVersionSummary(e.target.value)}
									placeholder="Describe this version (optional)"
									aria-label="Version description"
								/>
								<button type="button" className="ff-btn ff-btn-primary" onClick={saveVersion} disabled={versionBusy}>
									Save current version
								</button>
							</div>
							{versions.length === 0 && <p className="ff-muted">No saved versions yet.</p>}
							{versions.map((v) => (
								<div key={v.id} className="ff-card-soft ff-row-between">
									<div>
										<strong>Version {v.versionNumber}</strong>{" "}
										{v.changeOrigin === "SYSTEM_BACKUP" && <span className="ff-badge">Automatic backup</span>}
										<div className="ff-small ff-muted">
											{v.changeSummary || "Saved version"} · {new Date(v.createdAt).toLocaleString()}
										</div>
									</div>
									<div className="ff-row">
										<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => setViewVersion(v)}>
											View
										</button>
										{v.canRestore ? (
											<button type="button" className="ff-btn ff-btn-secondary ff-btn-sm" onClick={() => setRestoreTarget(v)}>
												Restore
											</button>
										) : (
											<span className="ff-small ff-muted" title="Saved before scene-by-scene editing">
												View only
											</span>
										)}
									</div>
								</div>
							))}
						</>
					)}
				</div>
			</Modal>

			<Modal isOpen={!!viewVersion} onClose={() => setViewVersion(null)} title={`Version ${viewVersion?.versionNumber ?? ""}`} maxWidth="820px">
				<pre className="ff-preview ff-screenplay-text">{viewVersion?.content || "(empty)"}</pre>
			</Modal>

			<Modal isOpen={showLegacy} onClose={() => setShowLegacy(false)} title="Screenplay text from before scene-by-scene editing" maxWidth="820px">
				<pre className="ff-preview ff-screenplay-text">{legacyContent}</pre>
			</Modal>

			<ConfirmDialog
				isOpen={!!restoreTarget}
				title={`Restore version ${restoreTarget?.versionNumber}?`}
				confirmLabel="Restore"
				busy={versionBusy}
				onConfirm={restore}
				onCancel={() => setRestoreTarget(null)}
			>
				Scene text will be put back as it was in this version. Your current text is saved as a new version first, so you can
				undo this.
			</ConfirmDialog>
		</div>
	);
}
