/**
 * Scripta — AI service.
 *
 * Every generate* call returns a proposal (AIGeneration) that changes nothing until the
 * user accepts it with applyGeneration (optionally edited) or discards it with rejectGeneration.
 */
import { api } from "../lib/api";
import { API_ENDPOINTS } from "../lib/constants";
import {
	AIGeneration,
	AIQuota,
	ApplyGenerationInput,
	ApplyGenerationResult,
	AssistantChatInput,
	AssistantChatReply,
	AssistantDraft,
	CharactersProposal,
	GenerateCharactersInput,
	GenerateIdeaInput,
	GenerateOutlineInput,
	GenerateSceneInput,
	GenerateStoryInput,
	IdeaProposal,
	ImproveSceneInput,
	OutlineProposal,
	PendingProposal,
	RejectGenerationResult,
	SceneProposal,
	StoryProposal,
} from "../types/ai";

type GenerationResponse<T> = { generation: AIGeneration<T> };

/** Long AI calls (a whole outline or scene) can take a while with a real model. */
const AI_TIMEOUT_MS = 180_000;

export class AIService {
	private async generate<T>(path: string, body: object): Promise<AIGeneration<T>> {
		const res = await api.post<GenerationResponse<T>>(path, body, { timeoutMs: AI_TIMEOUT_MS });
		return res.generation;
	}

	public getQuota(): Promise<AIQuota> {
		return api.get<AIQuota>(API_ENDPOINTS.AI.QUOTA);
	}

	public generateIdea(movieId: string, input: GenerateIdeaInput) {
		return this.generate<IdeaProposal>(API_ENDPOINTS.AI.GENERATE_IDEA(movieId), input);
	}

	public generateStory(movieId: string, input: GenerateStoryInput = {}) {
		return this.generate<StoryProposal>(API_ENDPOINTS.AI.GENERATE_STORY(movieId), input);
	}

	public generateCharacters(movieId: string, input: GenerateCharactersInput = {}) {
		return this.generate<CharactersProposal>(API_ENDPOINTS.AI.GENERATE_CHARACTERS(movieId), input);
	}

	public generateOutline(movieId: string, input: GenerateOutlineInput = {}) {
		return this.generate<OutlineProposal>(API_ENDPOINTS.AI.GENERATE_OUTLINE(movieId), input);
	}

	public generateScene(movieId: string, input: GenerateSceneInput) {
		return this.generate<SceneProposal>(API_ENDPOINTS.AI.GENERATE_SCENE(movieId), input);
	}

	public improveScene(movieId: string, input: ImproveSceneInput) {
		return this.generate<SceneProposal>(API_ENDPOINTS.AI.IMPROVE_SCENE(movieId), input);
	}

	/** Scripta AI chat. Only advice comes back: nothing in the movie is changed. */
	public askAssistant(movieId: string, input: AssistantChatInput): Promise<AssistantChatReply> {
		return api.post<AssistantChatReply>(API_ENDPOINTS.AI.ASSISTANT(movieId), input, { timeoutMs: 90_000 });
	}

	/** Scripta AI chat during new-movie setup, about the unsaved form. Nothing is created. */
	public askAssistantDraft(draft: AssistantDraft, messages: AssistantChatInput["messages"]): Promise<AssistantChatReply> {
		const { language, ...form } = draft;
		return api.post<AssistantChatReply>(API_ENDPOINTS.AI.ASSISTANT_DRAFT, { draft: form, messages, ...(language ? { language } : {}) }, { timeoutMs: 90_000 });
	}

	/** Unreviewed proposals for a movie (e.g. scenes drafted by "Write entire screenplay"). */
	public listPending(movieId: string): Promise<PendingProposal[]> {
		return api.get<PendingProposal[]>(API_ENDPOINTS.AI.PENDING(movieId));
	}

	public applyGeneration(generationId: string, input: ApplyGenerationInput = {}): Promise<ApplyGenerationResult> {
		return api.post<ApplyGenerationResult>(API_ENDPOINTS.AI.APPLY(generationId), input);
	}

	public rejectGeneration(generationId: string): Promise<RejectGenerationResult> {
		return api.post<RejectGenerationResult>(API_ENDPOINTS.AI.REJECT(generationId));
	}
}

export const aiService = new AIService();
