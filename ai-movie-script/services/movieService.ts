/**
 * FilmForge AI — Movie Service
 */

import { api } from "../lib/api";
import { API_ENDPOINTS } from "../lib/constants";
import {
	Movie,
	CreateMovieInput,
	UpdateMovieInput,
	MovieQueryParams,
} from "../types/movie";
import { PaginationMeta } from "../types/api";

export interface PaginatedMoviesResponse {
	items: Movie[];
	meta: PaginationMeta;
}

export class MovieService {
	/**
	 * List movie projects with optional filtering, search, and pagination
	 */
	public async getMovies(
		params?: MovieQueryParams
	): Promise<PaginatedMoviesResponse> {
		return api.get<PaginatedMoviesResponse>(API_ENDPOINTS.MOVIES.BASE, {
			params: params as Record<string, string | number | boolean | undefined | null>,
		});
	}

	/**
	 * Retrieve full details for a single movie project by its UUID
	 */
	public async getMovieById(movieId: string): Promise<Movie> {
		return api.get<Movie>(API_ENDPOINTS.MOVIES.BY_ID(movieId));
	}

	/**
	 * Create a new movie project
	 */
	public async createMovie(data: CreateMovieInput): Promise<Movie> {
		return api.post<Movie>(API_ENDPOINTS.MOVIES.BASE, data);
	}

	/**
	 * Update an existing movie project's metadata
	 */
	public async updateMovie(
		movieId: string,
		data: UpdateMovieInput
	): Promise<Movie> {
		return api.put<Movie>(API_ENDPOINTS.MOVIES.BY_ID(movieId), data);
	}

	/**
	 * Delete a movie project
	 */
	public async deleteMovie(movieId: string): Promise<void> {
		return api.delete<void>(API_ENDPOINTS.MOVIES.BY_ID(movieId));
	}
}

export const movieService = new MovieService();

