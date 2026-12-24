"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { FiArrowLeft, FiCheck, FiChevronRight, FiCopy, FiRefreshCw, FiSend } from "react-icons/fi";
import { HiSparkles } from "react-icons/hi2";
import { Movie, WorkflowStep } from "../../types/movie";
import { AssistantDraft, AssistantMessage } from "../../types/ai";
import { aiService } from "../../services/aiService";
import { errorMessage } from "../../hooks/useProposal";
import type { AssistantApplyTarget } from "../movie/WorkspaceContext";
import { flushAutosaves } from "../../lib/autosave";
import { useDraft } from "../../lib/drafts";
import { AutoTextarea } from "../ui/AutoTextarea";
import { UserAvatar } from "../layout/UserAvatar";
import { useAuth } from "../auth/AuthProvider";

type QuickAction = { label: string; prompt: string };

/** Suggestions offered for each stage. They only ask for advice: nothing is changed in the movie. */
export const STAGE_ACTIONS: Record<WorkflowStep, { greeting: string; actions: QuickAction[] }> = {
	idea: {
		greeting: "How can I help with your movie idea?",
		actions: [
			{ label: "Develop into a movie concept", prompt: "Help me develop my idea into an interesting movie concept: the hero, what they want, what stands in their way and what is at stake. Start directly with the new version of my idea, ready to use as it is, with no introduction. Then add a line with only --- and, after it, briefly explain what you changed." },
			{ label: "Improve this idea", prompt: "Improve my movie idea. Keep what works. Start directly with the new version of my idea, ready to use as it is, with no introduction. Then add a line with only --- and, after it, briefly explain what you changed." },
			{ label: "Suggest a better title", prompt: "Suggest five strong titles for my movie, with one line on why each works." },
			{ label: "Make it more exciting", prompt: "Make my idea more exciting with a stronger hook, higher stakes and a ticking clock. Start directly with the new version of my idea, ready to use as it is, with no introduction. Then add a line with only --- and, after it, briefly explain what you changed." },
		],
	},
	story: {
		greeting: "How can I help develop your story?",
		actions: [
			{ label: "Strengthen the structure", prompt: "Review my story's beginning, middle and ending. What are the weak points, and how do I fix them?" },
			{ label: "Raise the stakes", prompt: "How can I raise the stakes in my story so the audience cares more about the outcome?" },
			{ label: "Improve the ending", prompt: "Suggest ways to make my ending more surprising and satisfying, while staying true to the story." },
			{ label: "Find plot holes", prompt: "Check my story for plot holes, unclear motivations or logic problems." },
		],
	},
	characters: {
		greeting: "How can I help with your characters?",
		actions: [
			{ label: "Deepen the protagonist", prompt: "How can I make my protagonist deeper: a clearer want, need, flaw and arc?" },
			{ label: "Suggest a new character", prompt: "Suggest one new character who would add conflict or contrast to my cast. Describe their role, goal and personality." },
			{ label: "Improve relationships", prompt: "Suggest ways to create more tension and change in the relationships between my characters." },
			{ label: "Give each a distinct voice", prompt: "Describe how each of my characters should speak so their dialogue sounds distinct." },
		],
	},
	outline: {
		greeting: "How can I help with your outline?",
		actions: [
			{ label: "Check the pacing", prompt: "Review the pacing of my outline. Which parts drag or move too fast?" },
			{ label: "Find missing scenes", prompt: "Which important story beats or scenes are missing from my outline?" },
			{ label: "Strengthen act breaks", prompt: "How can I make my act breaks and midpoint stronger turning points?" },
			{ label: "Suggest a better opening", prompt: "Suggest a more gripping opening scene for my movie." },
		],
	},
	screenplay: {
		greeting: "How can I help with your screenplay?",
		actions: [
			{ label: "Improve the dialogue", prompt: "Suggest how to improve the dialogue in the scene I am writing. Give short examples." },
			{ label: "Make the action more visual", prompt: "How can I make the action lines in this scene more visual and cinematic?" },
			{ label: "What happens next?", prompt: "Suggest what could happen next in this scene, in a few options." },
			{ label: "Check formatting", prompt: "Check the screenplay formatting of this scene and tell me what to fix." },
		],
	},
	export: {
		greeting: "Getting ready to share your screenplay?",
		actions: [
			{ label: "Final read-through checklist", prompt: "Give me a short checklist to review my screenplay before I export and share it." },
			{ label: "Write a pitch", prompt: "Write a short, compelling pitch paragraph for my movie." },
			{ label: "Is it ready to share?", prompt: "Based on my project, what should I finish or polish before sharing the screenplay?" },
			{ label: "Suggest a logline", prompt: "Suggest three polished loglines for my movie's title page or pitch." },
		],
	},
};

const STAGE_LABEL: Record<WorkflowStep, string> = {
	idea: "Idea",
	story: "Story",
	characters: "Characters",
	outline: "Outline",
	screenplay: "Screenplay",
	export: "Export",
};

/** How much of the conversation is sent with each question. */
const HISTORY_SENT = 12;
const MAX_MESSAGE = 8000;

interface AssistantPanelProps {
	/** The movie being written. Without one (new-movie setup), `draft` is the context. */
	movie?: Movie | null;
	draft?: AssistantDraft;
	stage: WorkflowStep;
	sceneId?: string;
	/** Hides the panel; without it the panel cannot be hidden. */
	onCollapse?: () => void;
	/** Overrides where the conversation is kept. */
	historyKey?: string;
	/** The open editor that can take an answer (for review there), e.g. the Idea editor. */
	apply?: AssistantApplyTarget | null;
}

/** Where a conversation is kept for this tab. */
export const assistantHistoryKey = (movieId: string | null, stage: WorkflowStep) => (movieId ? `${movieId}:assistant:${stage}` : "new-movie:assistant");

/**
 * Scripta AI: a chat about the current movie and stage. Answers are advice only; the writer
 * copies what they want. Writing into the movie always goes through the review flow in the editor.
 */
export function AssistantPanel({ movie, draft, stage, sceneId, onCollapse, historyKey, apply }: AssistantPanelProps) {
	// One conversation per movie and stage, kept for this tab and cleared at sign-out.
	const [stored, setMessages] = useDraft<AssistantMessage[]>(historyKey ?? assistantHistoryKey(movie?.id ?? null, stage));
	const messages = stored ?? [];
	const [input, setInput] = useState("");
	const [busy, setBusy] = useState(false);
	const [copied, setCopied] = useState<number | null>(null);
	const scroller = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLTextAreaElement>(null);
	const { greeting, actions } = STAGE_ACTIONS[stage];
	const { user } = useAuth();

	useEffect(() => {
		scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
	}, [messages.length, busy]);

	const ask = async (question: string, base: AssistantMessage[] = messages) => {
		const text = question.trim().slice(0, MAX_MESSAGE);
		if (!text || busy) return;
		const asked: AssistantMessage[] = [...base, { role: "user", content: text, at: new Date().toISOString() }];
		setMessages(asked);
		setInput("");
		setBusy(true);
		try {
			// The assistant reads the saved movie, so save what was just typed first.
			if (movie) await flushAutosaves().catch(() => false);
			const history = asked
				.filter((m) => !m.failed)
				.slice(-HISTORY_SENT)
				.map(({ role, content }) => ({ role, content: content.slice(0, MAX_MESSAGE) }));
			// The conversation sent must start with the writer.
			while (history.length > 1 && history[0]!.role !== "user") history.shift();
			const res = movie
				? await aiService.askAssistant(movie.id, { stage, messages: history, sceneId: stage === "screenplay" ? sceneId : undefined })
				: await aiService.askAssistantDraft(draft ?? {}, history);
			setMessages([...asked, { role: "assistant", content: res.reply, at: new Date().toISOString() }]);
		} catch (err) {
			setMessages([...asked, { role: "assistant", content: errorMessage(err, "Scripta AI could not answer. Please try again."), failed: true }]);
		} finally {
			setBusy(false);
		}
	};

	/** Asks the last question again after a failed answer. */
	const retry = () => {
		const lastQuestion = [...messages].reverse().find((m) => m.role === "user");
		if (!lastQuestion) return;
		const index = messages.lastIndexOf(lastQuestion);
		void ask(lastQuestion.content, messages.slice(0, index));
	};

	const copy = async (index: number, text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setCopied(index);
			setTimeout(() => setCopied((c) => (c === index ? null : c)), 1600);
		} catch {
			// Clipboard blocked: the text can still be selected by hand.
		}
	};

	const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
			e.preventDefault();
			void ask(input);
		}
	};

	return (
		<aside className="ai-panel" aria-label="Scripta AI chat">
			<header className="ai-panel-head">
				<strong className="ai-panel-title">Chat</strong>
				<span className="ai-panel-stage">{STAGE_LABEL[stage]}</span>
				<div className="ai-panel-actions">
					<button type="button" className="ai-text-btn" onClick={() => setMessages(null)} disabled={busy || messages.length === 0} title="Start a new conversation">
						Reset
					</button>
					{onCollapse && (
						<button type="button" className="ai-icon-btn" onClick={onCollapse} title="Hide chat" aria-label="Hide chat">
							<FiChevronRight size={18} />
						</button>
					)}
				</div>
			</header>

			<div className="ai-thread" ref={scroller} aria-live="polite">
				<div className="ai-row">
					<span className="ai-orb" aria-hidden />
					<div className="ai-text">{greeting}</div>
				</div>

				{messages.length === 0 && (
					<div className="ai-suggest" role="group" aria-label="Suggestions">
						{actions.map((a) => (
							<button key={a.label} type="button" className="ai-suggest-item" onClick={() => void ask(a.prompt)} disabled={busy}>
								<HiSparkles size={14} aria-hidden /> {a.label}
							</button>
						))}
					</div>
				)}

				{messages.map((m, i) =>
					m.role === "user" ? (
						<div key={i} className="ai-row ai-row-user">
							<UserAvatar name={user?.name} avatarUrl={user?.avatar} size={28} className="ai-user-avatar" />
							<div className="ai-text">{m.content}</div>
						</div>
					) : (
						<div key={i} className={`ai-row${m.failed ? " is-failed" : ""}`}>
							<span className="ai-orb" aria-hidden />
							<div className="ai-body">
								<div className="ai-text">{m.content}</div>
								<div className="ai-msg-actions">
									{m.failed ? (
										i === messages.length - 1 && (
											<button type="button" className="ai-link-btn" onClick={retry} disabled={busy}>
												<FiRefreshCw size={13} /> Try again
											</button>
										)
									) : (
										<>
											{apply && (
												<button type="button" className="ai-link-btn" onClick={() => apply.receive(m.content)} title="Review it in the editor before anything changes">
													<FiArrowLeft size={13} /> {apply.label}
												</button>
											)}
											<button type="button" className="ai-link-btn" onClick={() => void copy(i, m.content)}>
												{copied === i ? <FiCheck size={13} /> : <FiCopy size={13} />} {copied === i ? "Copied" : "Copy"}
											</button>
										</>
									)}
								</div>
							</div>
						</div>
					)
				)}

				{busy && (
					<div className="ai-row" role="status">
						<span className="ai-orb" aria-hidden />
						<div className="ai-typing" aria-label="Scripta AI is thinking">
							<span />
							<span />
							<span />
						</div>
					</div>
				)}
			</div>

			{messages.length > 0 && (
				<div className="ai-chips-inline" role="group" aria-label="Suggestions">
					{actions.map((a) => (
						<button key={a.label} type="button" className="ai-chip-sm" onClick={() => void ask(a.prompt)} disabled={busy}>
							{a.label}
						</button>
					))}
				</div>
			)}

			<form
				className="ai-composer"
				onSubmit={(e) => {
					e.preventDefault();
					void ask(input);
				}}
			>
				<div className="ai-input-wrap">
					<AutoTextarea
						ref={inputRef}
						minRows={1}
						className="ai-input"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						onKeyDown={onKeyDown}
						placeholder="Make a request…"
						aria-label="Ask Scripta AI"
						maxLength={MAX_MESSAGE}
					/>
					<button type="submit" className="ai-send" disabled={busy || !input.trim()} aria-label="Send">
						<FiSend size={16} />
					</button>
				</div>
			</form>
		</aside>
	);
}
