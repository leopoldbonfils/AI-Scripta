/**
 * Scripta — Authentication Service
 */

import { api } from "../lib/api";
import { API_ENDPOINTS, CSRF_HEADER } from "../lib/constants";
import { ApiClientError } from "../lib/api";
import { authTokens } from "../lib/auth";
import { announceSession, withSessionLock } from "../lib/sessionSync";
import {
	User,
	AuthResponse,
	RegisterInput,
	LoginInput,
} from "../types/user";

export class AuthService {
	/**
	 * Register a new user account
	 */
	public async register(input: RegisterInput): Promise<AuthResponse> {
		const response = await withSessionLock(() =>
			api.post<AuthResponse>(API_ENDPOINTS.AUTH.REGISTER, input, { skipAuth: true })
		);
		this.startSession(response);

		return response;
	}

	/**
	 * Log in with existing credentials
	 */
	public async login(input: LoginInput): Promise<AuthResponse> {
		const response = await withSessionLock(() =>
			api.post<AuthResponse>(API_ENDPOINTS.AUTH.LOGIN, input, { skipAuth: true })
		);
		this.startSession(response);

		return response;
	}

	private startSession(response: AuthResponse): void {
		if (!response?.tokens || !response?.user) return;
		authTokens.setTokens(response.tokens);
		authTokens.setCurrentUser(response.user);
		announceSession({ type: "signed-in", userId: response.user.id });
	}

	/**
	 * Restore a session from the httpOnly refresh cookie (used after a page reload).
	 * Returns the user profile, or null when there is no valid session.
	 * Throws on a temporary problem, so the caller can try again instead of signing the user out.
	 */
	public async restoreSession(): Promise<User | null> {
		const accessToken = await api.refreshAccessToken();
		if (!accessToken) return null;
		try {
			return await this.getMe();
		} catch (err) {
			if (!(err instanceof ApiClientError) || err.statusCode !== 401) throw err;
			authTokens.clearTokens();
			return null;
		}
	}

	/**
	 * Log out: revokes the refresh cookie server-side and clears in-memory state.
	 */
	public async logout(): Promise<void> {
		try {
			await withSessionLock(() =>
				api.post<null>(API_ENDPOINTS.AUTH.LOGOUT, undefined, {
					skipAuth: true,
					timeoutMs: 15000,
					headers: { [CSRF_HEADER.name]: CSRF_HEADER.value },
				})
			);
		} catch {
			// Even if the server call fails, clear local state.
		} finally {
			authTokens.clearTokens();
			announceSession({ type: "signed-out" });
		}
	}

	/**
	 * Fetch currently authenticated user profile
	 */
	public async getMe(): Promise<User> {
		const user = await api.get<User>(API_ENDPOINTS.AUTH.ME);
		if (user) {
			authTokens.setCurrentUser(user);
		}
		return user;
	}

	/**
	 * Synchronous checks
	 */
	public isAuthenticated(): boolean {
		return authTokens.isAuthenticated();
	}

	public getCurrentUser(): User | null {
		return authTokens.getCurrentUser();
	}
}

export const authService = new AuthService();

