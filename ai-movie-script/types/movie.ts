/**
 * Movie Domain Types
 */

import { EditBase, PaginationParams } from "./api";
import { Story } from "./story";
import { Character } from "./character";
import { StoryAct, Scene, Screenplay } from "./screenplay";
import { User } from "./user";

export type MovieStatus = "IDEA" | "STORY" | "OUTLINE" | "SCRIPT" | "COMPLETED";

export type CollaboratorRole = "VIEWER" | "EDITOR" | "CO_WRITER";

export interface MovieCollaborator {
	id: string; // UUID
	movieId: string;
	userId: string;
	role: CollaboratorRole;
	createdAt: string;
	user?: User;
}

export interface MovieStats {
	charactersCount: number;
	scenesCount: number;
	scenesWritten: number;
	actsCount: number;
	screenplaysCount: number;
}

export type WorkflowStep = "idea" | "story" | "characters" | "outline" | "screenplay" | "export";

/** Six-step progress, derived by the backend from the movie's real data. */
export interface MovieWorkflow {
	idea: boolean;
	story: boolean;
	characters: boolean;
	outline: boolean;
	screenplay: boolean;
	scenesTotal: number;
	scenesWritten: number;
	nextStep: WorkflowStep;
}

export interface MovieCount {
	characters: number;
	scenes: number;
	acts: number;
	screenplays: number;
}

export interface Movie {
	id: string; // UUID
	userId: string;
	title: string;
	description: string | null;
	originalIdea: string | null;
	genre: string | null;
	tone: string | null;
	language: string;
	targetLength: string | null;
	status: MovieStatus;
	coverImage: string | null;
	createdAt: string;
	updatedAt: string;

	progress?: number;
	workflow?: MovieWorkflow;
	stats?: MovieStats;
	_count?: MovieCount;

	story?: Story | null;
	characters?: Character[];
	acts?: StoryAct[];
	scenes?: Scene[];
	screenplays?: Screenplay[];
	collaborators?: MovieCollaborator[];
}

export interface CreateMovieInput {
	title: string;
	description?: string;
	originalIdea?: string;
	genre?: string;
	tone?: string;
	language?: string;
	targetLength?: string;
	status?: MovieStatus;
	coverImage?: string;
}

/** Status is not editable: the backend derives it from the movie's content. */
export type UpdateMovieInput = Partial<Omit<CreateMovieInput, "status">> & EditBase;

export interface MovieQueryParams extends PaginationParams {
	search?: string;
	genre?: string;
	tone?: string;
	/** One status, or several separated by commas. */
	status?: string;
	sortBy?: "createdAt" | "updatedAt" | "title";
	sortOrder?: "asc" | "desc";
}

export interface AddCollaboratorInput {
	email: string;
	role?: CollaboratorRole;
}

export interface UpdateCollaboratorInput {
	role: CollaboratorRole;
}

