"use client";

/**
 * Scripta — useMovie Hook
 *
 * Loads, manages, updates, and deletes an individual movie project by its UUID.
 * Handles loading, not-found (404), and forbidden (403) states.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { movieService } from "../services/movieService";
import { movieStore } from "../store/movieStore";
import { Movie, UpdateMovieInput } from "../types/movie";
import { ApiClientError } from "../lib/api";
import { discardAutosaves, flushAutosaves } from "../lib/autosave";

/** Loading waits this long for saves from the previous step, so it never shows text from before them. */
const PENDING_SAVE_WAIT_MS = 5000;

export function useMovie(movieId?: string | null) {
	const [movie, setMovie] = useState<Movie | null>(null);
	const [isLoading, setIsLoading] = useState<boolean>(true);
	const [error, setError] = useState<string | null>(null);
	const [isNotFound, setIsNotFound] = useState<boolean>(false);
	const [isUnauthorized, setIsUnauthorized] = useState<boolean>(false);

	const latestLoad = useRef(0);
	const patchCount = useRef(0);

	/** Applies an autosave result to the loaded movie, without fetching everything again. */
	const patchMovie = useCallback((change: (movie: Movie) => Movie) => {
		patchCount.current++;
		setMovie((current) => (current ? change(current) : current));
	}, []);

	/** Loads the movie. `silent` refreshes data in place without showing the loading state. */
	const fetchMovie = useCallback(async (silent = false) => {
		if (!movieId) {
			setMovie(null);
			setIsLoading(false);
			return;
		}

		const load = ++latestLoad.current;
		if (!silent) setIsLoading(true);
		setError(null);
		setIsNotFound(false);
		setIsUnauthorized(false);

		try {
			await Promise.race([flushAutosaves(), new Promise((resolve) => setTimeout(resolve, PENDING_SAVE_WAIT_MS))]);
			let data: Movie;
			let patchesBefore: number;
			do {
				// A save that finished meanwhile may be missing from the answer: ask again.
				patchesBefore = patchCount.current;
				data = await movieService.getMovieById(movieId);
				if (load !== latestLoad.current) return; // a newer load is on its way
			} while (patchesBefore !== patchCount.current);
			setMovie(data);
			movieStore.setActiveMovie(data);
		} catch (err: unknown) {
			if (load !== latestLoad.current) return;
			if (err instanceof ApiClientError) {
				if (err.statusCode === 404) {
					setIsNotFound(true);
					setError("Movie project not found.");
				} else if (err.statusCode === 403) {
					setIsUnauthorized(true);
					setError("You do not have permission to access this movie project.");
				} else {
					setError(err.message);
				}
			} else {
				setError(
					err instanceof Error
						? err.message
						: "Failed to load movie project details."
				);
			}
			if (!silent) setMovie(null);
		} finally {
			if (load === latestLoad.current) setIsLoading(false);
		}
	}, [movieId]);

	const reload = useCallback(() => fetchMovie(true), [fetchMovie]);

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- shows the loading state for the request it starts
		fetchMovie();
	}, [fetchMovie]);

	const updateMovie = useCallback(
		async (data: UpdateMovieInput): Promise<Movie> => {
			if (!movieId) throw new Error("No active movie ID to update");
			const updated = await movieService.updateMovie(movieId, data);
			movieStore.updateMovie(movieId, updated);
			// The update response is a summary; reload the full movie (story, characters, scenes).
			await fetchMovie(true);
			return updated;
		},
		[movieId, fetchMovie]
	);

	const deleteMovie = useCallback(async (): Promise<void> => {
		if (!movieId) throw new Error("No active movie ID to delete");
		try {
			await movieService.deleteMovie(movieId);
			discardAutosaves(`${movieId}:`);
			movieStore.removeMovie(movieId);
			setMovie(null);
		} catch (err: unknown) {
			const msg =
				err instanceof Error ? err.message : "Failed to delete movie";
			setError(msg);
			throw err;
		}
	}, [movieId]);

	return {
		movie,
		isLoading,
		error,
		isNotFound,
		isUnauthorized,
		refetch: fetchMovie,
		reload,
		patchMovie,
		updateMovie,
		deleteMovie,
	};
}

