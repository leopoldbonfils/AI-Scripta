/**
 * FilmForge AI — "Write entire screenplay".
 *
 * Drafts every scene that has no text yet. Drafts are ordinary AI proposals that the
 * writer reviews scene by scene; nothing is written into the screenplay until accepted.
 */
import { api } from "../lib/api";
import { API_ENDPOINTS } from "../lib/constants";
import { ScreenplayWritingJob } from "../types/ai";

export class ScreenplayWriterService {
	public start(movieId: string, instructions?: string): Promise<{ job: ScreenplayWritingJob; alreadyRunning: boolean }> {
		return api.post(API_ENDPOINTS.WRITE_SCREENPLAY.START(movieId), { instructions: instructions || undefined });
	}

	public getLatest(movieId: string): Promise<ScreenplayWritingJob | null> {
		return api.get<ScreenplayWritingJob | null>(API_ENDPOINTS.WRITE_SCREENPLAY.LATEST(movieId));
	}

	public cancel(movieId: string, jobId: string): Promise<ScreenplayWritingJob> {
		return api.post<ScreenplayWritingJob>(API_ENDPOINTS.WRITE_SCREENPLAY.CANCEL(movieId, jobId));
	}
}

export const screenplayWriterService = new ScreenplayWriterService();
