/**
 * FilmForge AI — Outline & screenplay service.
 *
 * Screenplay text is edited per scene. The movie's main screenplay is assembled from the
 * scenes automatically and is what version history and export use.
 */
import { api } from "../lib/api";
import { API_ENDPOINTS } from "../lib/constants";
import {
	CreateActInput,
	CreateSceneInput,
	ExportFormat,
	ExportOptions,
	MainScreenplayResponse,
	RestoreVersionResult,
	Scene,
	ScreenplayVersion,
	StoryAct,
	UpdateActInput,
	UpdateSceneInput,
} from "../types/screenplay";

export class ScreenplayService {
	// ----- Main screenplay & versions -----
	public getMainScreenplay(movieId: string): Promise<MainScreenplayResponse> {
		return api.get<MainScreenplayResponse>(API_ENDPOINTS.MOVIES.SCREENPLAY(movieId));
	}

	public getVersions(screenplayId: string): Promise<ScreenplayVersion[]> {
		return api.get<ScreenplayVersion[]>(API_ENDPOINTS.SCREENPLAYS.VERSIONS(screenplayId));
	}

	public getVersion(screenplayId: string, versionId: string): Promise<ScreenplayVersion> {
		return api.get<ScreenplayVersion>(API_ENDPOINTS.SCREENPLAYS.VERSION_BY_ID(screenplayId, versionId));
	}

	public saveVersion(screenplayId: string, changeSummary?: string): Promise<ScreenplayVersion> {
		return api.post<ScreenplayVersion>(API_ENDPOINTS.SCREENPLAYS.VERSIONS(screenplayId), { changeSummary });
	}

	public restoreVersion(screenplayId: string, versionId: string): Promise<RestoreVersionResult> {
		return api.post<RestoreVersionResult>(API_ENDPOINTS.SCREENPLAYS.RESTORE_VERSION(screenplayId, versionId));
	}

	public exportScreenplay(screenplayId: string, format: ExportFormat, options: ExportOptions = {}): Promise<Blob> {
		return api.downloadBlob(API_ENDPOINTS.SCREENPLAYS.EXPORT(screenplayId, format), {
			includeTitlePage: options.includeTitlePage ? "true" : undefined,
			versionId: options.versionId,
		});
	}

	// ----- Acts -----
	public createAct(movieId: string, data: CreateActInput): Promise<StoryAct> {
		return api.post<StoryAct>(API_ENDPOINTS.MOVIES.ACTS(movieId), data);
	}

	public updateAct(actId: string, data: UpdateActInput): Promise<StoryAct> {
		return api.put<StoryAct>(API_ENDPOINTS.ACTS.BY_ID(actId), data);
	}

	public deleteAct(actId: string): Promise<void> {
		return api.delete<void>(API_ENDPOINTS.ACTS.BY_ID(actId));
	}

	// ----- Scenes -----
	public createScene(movieId: string, data: CreateSceneInput): Promise<Scene> {
		return api.post<Scene>(API_ENDPOINTS.MOVIES.SCENES(movieId), data);
	}

	public updateScene(sceneId: string, data: UpdateSceneInput): Promise<Scene> {
		return api.put<Scene>(API_ENDPOINTS.SCENES.BY_ID(sceneId), data);
	}

	public deleteScene(sceneId: string): Promise<void> {
		return api.delete<void>(API_ENDPOINTS.SCENES.BY_ID(sceneId));
	}

	public reorderScenes(movieId: string, sceneIds: string[]): Promise<Scene[]> {
		return api.patch<Scene[]>(API_ENDPOINTS.MOVIES.REORDER_SCENES(movieId), { sceneIds });
	}
}

export const screenplayService = new ScreenplayService();
