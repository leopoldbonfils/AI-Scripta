import { readDraft, useDraft, writeDraft } from "./drafts";

/**
 * Remembers which movie the writer is creating through "New Movie", so the sidebar keeps
 * "New Movie" highlighted while they set it up and write it in the workspace. Choosing
 * "My Movies" (or opening another movie) ends it. Kept for this tab, cleared at logout.
 */
const KEY = "new-movie:workspace";

export function markNewMovieWorkspace(movieId: string): void {
	if (readDraft<string>(KEY) !== movieId) writeDraft(KEY, movieId);
}

export function clearNewMovieWorkspace(): void {
	if (readDraft<string>(KEY) !== null) writeDraft(KEY, null);
}

/** The movie being created through "New Movie", if any. Updates when it changes. */
export function useNewMovieWorkspace(): string | null {
	const [value] = useDraft<unknown>(KEY);
	return typeof value === "string" ? value : null;
}
