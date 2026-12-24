/**
 * AI types for the six-step workflow.
 *
 * Every AI result is a proposal (status COMPLETED) that the user reviews:
 * accept (optionally edited) -> ACCEPTED, reject -> REJECTED.
 */
import { PaginationParams } from "./api";
import { WorkflowStep } from "./movie";

export type GenerationStatus = "PENDING" | "COMPLETED" | "FAILED" | "ACCEPTED" | "REJECTED";

export type GenerationType =
	| "IDEA_DEVELOPMENT"
	| "STORY_DEVELOPMENT"
	| "CHARACTER_GENERATION"
	| "OUTLINE_GENERATION"
	| "SCENE_GENERATION"
	| "SCENE_IMPROVEMENT";

export interface AIGeneration<TOutput = unknown> {
	id: string;
	userId: string;
	movieId: string | null;
	generationType: GenerationType | string;
	input: string;
	output: string | null;
	status: GenerationStatus;
	errorMessage: string | null;
	createdAt: string;
	parsedOutput?: TOutput;
}

/** An unreviewed AI result (from GET /ai/movies/:movieId/pending). */
export interface PendingProposal<TOutput = unknown> {
	id: string;
	generationType: GenerationType | string;
	createdAt: string;
	parsedOutput: TOutput;
	parsedInput: unknown;
}

export interface IdeaProposal {
	titles: string[];
	logline: string;
	coreConcept: string;
	storylineDirection: string;
	genreAlignment?: string;
	estimatedToneAndPacing?: string;
}

export interface StoryProposal {
	logline: string;
	shortSynopsis: string;
	fullSynopsis: string;
	beginning: string;
	middle: string;
	ending: string;
	majorDramaticQuestion?: string;
	centralTheme: string;
	setting: string;
}

export interface CharacterProposalItem {
	name: string;
	age?: string | null;
	role?: string | null;
	personality?: string | null;
	background?: string | null;
	goals?: string | null;
	fears?: string | null;
	characterArc?: string | null;
	description?: string | null;
}

export interface CharactersProposal {
	characters: CharacterProposalItem[];
}

export interface OutlineProposalScene {
	sceneNumber: number;
	title: string;
	location?: string;
	timeOfDay?: string;
	description?: string;
	characters?: string[];
}

export interface OutlineProposal {
	acts: Array<{ actNumber: number; title: string; description?: string; scenes: OutlineProposalScene[] }>;
}

export interface SceneProposal {
	sceneId: string;
	sceneNumber: number;
	title: string;
	content: string;
	/** Present for improvements: the text that was improved. */
	originalContent?: string;
	action?: SceneImprovementAction;
}

export interface GenerateIdeaInput {
	idea: string;
	genre?: string;
	tone?: string;
	language?: string;
	preferences?: string;
}

export interface GenerateStoryInput {
	theme?: string;
	setting?: string;
	preferences?: string;
}

export interface GenerateCharactersInput {
	count?: number;
	specificRequirements?: string;
}

export interface GenerateOutlineInput {
	preferences?: string;
}

export interface GenerateSceneInput {
	sceneId: string;
	instructions?: string;
}

/** The five "Improve with AI" options. */
export type SceneImprovementAction = "REWRITE" | "IMPROVE_DIALOGUE" | "EXPAND" | "SHORTEN" | "POLISH";

export interface ImproveSceneInput {
	sceneId: string;
	sceneContent?: string;
	action: SceneImprovementAction;
	instructions?: string;
}

export interface ApplyGenerationInput {
	editedOutput?: unknown;
	/** Must be true when accepting would replace content the user already has. */
	confirmOverwrite?: boolean;
}

export interface ApplyGenerationResult {
	generationId: string;
	generationType: string;
	status: GenerationStatus;
	appliedData?: unknown;
	summary?: { created?: number; skippedDuplicates?: string[]; scenes?: number; backedUpWrittenScenes?: number };
}

export interface RejectGenerationResult {
	generationId: string;
	status: GenerationStatus;
}

export interface ListGenerationsParams extends PaginationParams {
	movieId?: string;
	generationType?: string;
	status?: GenerationStatus;
}

export interface AIQuota {
	tier: string;
	limit: number;
	usedToday: number;
	remaining: number;
	canGenerate: boolean;
	resetAt: string;
}

export type ScreenplayJobStatus = "QUEUED" | "RUNNING" | "PAUSED" | "COMPLETED" | "FAILED" | "CANCELLED";

/** "Write entire screenplay" progress. */
export interface ScreenplayWritingJob {
	id: string;
	movieId: string;
	status: ScreenplayJobStatus;
	progressPercent: number;
	currentStage: string;
	currentSceneNumber: number | null;
	totalScenes: number;
	completedScenes: number;
	failedScenes: number;
	lastError: string | null;
	startedAt: string | null;
	completedAt: string | null;
	updatedAt: string;
}

/** One message in the Scripta AI chat. */
export interface AssistantMessage {
	role: "user" | "assistant";
	content: string;
	/** When it was sent (ISO). Not sent to the server. */
	at?: string;
	/** Shown in the chat when an answer could not be fetched. Never sent to the server. */
	failed?: boolean;
}

export interface AssistantChatInput {
	stage: WorkflowStep;
	messages: Array<Pick<AssistantMessage, "role" | "content">>;
	/** The scene open in the screenplay editor. */
	sceneId?: string;
}

/** The unsaved new-movie form, used as context before the movie exists. */
export interface AssistantDraft {
	title?: string;
	genre?: string;
	tone?: string;
	idea?: string;
	/** Writing language chosen in the setup form: "auto" or a language code. */
	language?: string;
}

export interface AssistantChatReply {
	reply: string;
	stage: WorkflowStep;
}
