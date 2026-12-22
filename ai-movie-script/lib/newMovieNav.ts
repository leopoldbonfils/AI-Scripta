import { readDraft, writeDraft } from "./drafts";

/**
 * Remembers which movie the writer just set up through "New Movie", so the sidebar keeps
 * "New Movie" highlighted while they write it. Opening the movie list clears it, so movies
 * reopened from "My Movies" highlight "My Movies" again. Session-only, cleared at logout.
 */
const KEY = "new-movie:workspace";

export function markNewMovieWorkspace(movieId: string): void {
	writeDraft(KEY, movieId);
}

export function clearNewMovieWorkspace(): void {
	writeDraft(KEY, null);
}

export function getNewMovieWorkspace(): string | null {
	const value = readDraft<unknown>(KEY);
	return typeof value === "string" ? value : null;
}
