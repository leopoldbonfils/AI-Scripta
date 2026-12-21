/**
 * Standard Scripta API Response Envelopes & Types
 */

export interface ApiResponse<T = unknown> {
	success: boolean;
	statusCode?: number;
	message?: string;
	data: T;
	error?: string | null;
	meta?: PaginationMeta;
}

export interface ApiErrorDetail {
	field?: string;
	message: string;
}

export interface ApiErrorResponse {
	success: false;
	statusCode: number;
	message: string;
	errors?: ApiErrorDetail[];
	timestamp?: string;
	code?: string;
	/** Backend envelope: { error: { code, details } } */
	error?: { code?: string; details?: unknown } | null;
}

export interface MovieCounts {
	all: number;
	ideas: number;
	inProgress: number;
	completed: number;
}

export interface PaginationMeta {
	total: number;
	page: number;
	limit: number;
	totalPages: number;
	/** Movie list only: totals over all of the user's movies, ignoring search and filters. */
	counts?: MovieCounts;
	hasNext?: boolean;
	hasPrev?: boolean;
}

export interface PaginationParams {
	page?: number;
	limit?: number;
}

/**
 * Optional on updates: the last known server values of the changed fields. The server then
 * answers 409 EDIT_CONFLICT instead of overwriting a change made somewhere else.
 */
export interface EditBase {
	base?: Record<string, string | null>;
}
