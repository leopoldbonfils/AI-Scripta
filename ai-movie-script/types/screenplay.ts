/**
 * Outline and screenplay types.
 * Scene.content is the only place screenplay text is written. The movie's main
 * Screenplay is assembled from scenes and used for versions and export.
 */
import { EditBase } from "./api";

export interface StoryAct {
	id: string;
	movieId: string;
	actNumber: number;
	title: string;
	description: string | null;
	scenes?: Scene[];
}

export interface CreateActInput {
	actNumber: number;
	title: string;
	description?: string;
}

export type UpdateActInput = Partial<CreateActInput> & EditBase;

export interface Scene {
	id: string;
	movieId: string;
	actId: string | null;
	sceneNumber: number;
	title: string;
	location: string | null;
	timeOfDay: string | null;
	description: string | null;
	characters: string[];
	content: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface CreateSceneInput {
	actId?: string | null;
	sceneNumber?: number;
	title: string;
	location?: string;
	timeOfDay?: string;
	description?: string;
	characters?: string[];
	content?: string | null;
}

export type UpdateSceneInput = Partial<CreateSceneInput> & EditBase;

export interface ScreenplayVersion {
	id: string;
	screenplayId: string;
	versionNumber: number;
	title: string;
	content: string;
	pageCount: number;
	wordCount: number;
	changeSummary: string | null;
	changeOrigin?: string | null;
	/** False for versions saved before scene-by-scene editing (view only). */
	canRestore?: boolean;
	createdAt: string;
}

export interface Screenplay {
	id: string;
	movieId: string;
	title: string;
	content: string;
	pageCount: number;
	wordCount: number;
	version: number;
	assembledFromScenes: boolean;
	updatedAt: string;
}

export interface MainScreenplayResponse {
	screenplay: Screenplay | null;
	/** Screenplay text written before scene-by-scene editing, kept visible until replaced. */
	legacyContent: string | null;
}

export interface RestoreVersionResult {
	restoredFromVersion: number;
	restoredScenes: number;
	missingScenes: string[];
}

export type ExportFormat = "pdf" | "docx" | "txt";

export interface ExportOptions {
	includeTitlePage?: boolean;
	versionId?: string;
}
