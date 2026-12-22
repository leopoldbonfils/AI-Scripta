/**
 * Application Constants & API Endpoints
 */

export const API_BASE_URL =
	process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export const STORAGE_KEYS = {
	// The refresh token is an httpOnly cookie set by the backend; it is never stored by JS.
	USER_PROFILE: "ff_user_profile",
} as const;

/** CSRF guard header required by POST /auth/refresh and /auth/logout. */
export const CSRF_HEADER = { name: "X-Requested-With", value: "Scripta" } as const;

export const API_ENDPOINTS = {
	AUTH: {
		REGISTER: "/auth/register",
		LOGIN: "/auth/login",
		REFRESH: "/auth/refresh",
		LOGOUT: "/auth/logout",
		ME: "/auth/me",
	},
	MOVIES: {
		BASE: "/movies",
		BY_ID: (id: string) => `/movies/${id}`,
		STORY: (movieId: string) => `/movies/${movieId}/story`,
		CHARACTERS: (movieId: string) => `/movies/${movieId}/characters`,
		ACTS: (movieId: string) => `/movies/${movieId}/acts`,
		SCENES: (movieId: string) => `/movies/${movieId}/scenes`,
		REORDER_SCENES: (movieId: string) => `/movies/${movieId}/scenes/reorder`,
		/** The movie's main screenplay, assembled from scene text. */
		SCREENPLAY: (movieId: string) => `/movies/${movieId}/screenplay`,
	},
	CHARACTERS: {
		BY_ID: (id: string) => `/characters/${id}`,
	},
	ACTS: {
		BY_ID: (id: string) => `/acts/${id}`,
	},
	SCENES: {
		BY_ID: (id: string) => `/scenes/${id}`,
	},
	SCREENPLAYS: {
		VERSIONS: (id: string) => `/screenplays/${id}/versions`,
		VERSION_BY_ID: (id: string, versionId: string) => `/screenplays/${id}/versions/${versionId}`,
		RESTORE_VERSION: (id: string, versionId: string) => `/screenplays/${id}/versions/${versionId}/restore`,
		EXPORT: (id: string, format: "pdf" | "docx" | "txt") => `/screenplays/${id}/export/${format}`,
	},
	AI: {
		QUOTA: "/ai/quota",
		GENERATE_IDEA: (movieId: string) => `/ai/movies/${movieId}/generate-idea`,
		GENERATE_STORY: (movieId: string) => `/ai/movies/${movieId}/generate-story`,
		GENERATE_CHARACTERS: (movieId: string) => `/ai/movies/${movieId}/generate-characters`,
		GENERATE_OUTLINE: (movieId: string) => `/ai/movies/${movieId}/generate-outline`,
		GENERATE_SCENE: (movieId: string) => `/ai/movies/${movieId}/generate-scene`,
		IMPROVE_SCENE: (movieId: string) => `/ai/movies/${movieId}/improve-scene`,
		PENDING: (movieId: string) => `/ai/movies/${movieId}/pending`,
		/** Scripta AI chat: advice about the movie at the current stage; changes nothing. */
		ASSISTANT: (movieId: string) => `/ai/movies/${movieId}/assistant`,
		/** The same, while a new movie is set up and not saved yet. */
		ASSISTANT_DRAFT: "/ai/assistant",
		APPLY: (id: string) => `/ai/generations/${id}/apply`,
		REJECT: (id: string) => `/ai/generations/${id}/reject`,
	},
	/** "Write entire screenplay" */
	WRITE_SCREENPLAY: {
		START: (movieId: string) => `/movies/${movieId}/write-screenplay/start`,
		LATEST: (movieId: string) => `/movies/${movieId}/write-screenplay/latest`,
		CANCEL: (movieId: string, jobId: string) => `/movies/${movieId}/write-screenplay/jobs/${jobId}/cancel`,
	},
	HEALTH: "/health",
} as const;

