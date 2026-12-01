/**
 * FilmForge AI — Authentication Service
 */

import { api } from "../lib/api";
import { API_ENDPOINTS, CSRF_HEADER } from "../lib/constants";
import { authTokens } from "../lib/auth";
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
		const response = await api.post<AuthResponse>(
			API_ENDPOINTS.AUTH.REGISTER,
			input,
			{ skipAuth: true }
		);

		if (response?.tokens && response?.user) {
			authTokens.setTokens(response.tokens);
			authTokens.setCurrentUser(response.user);
		}

		return response;
	}

	/**
	 * Log in with existing credentials
	 */
	public async login(input: LoginInput): Promise<AuthResponse> {
		const response = await api.post<AuthResponse>(
			API_ENDPOINTS.AUTH.LOGIN,
			input,
			{ skipAuth: true }
		);

		if (response?.tokens && response?.user) {
			authTokens.setTokens(response.tokens);
			authTokens.setCurrentUser(response.user);
		}

		return response;
	}

	/**
	 * Restore a session from the httpOnly refresh cookie (used after a page reload).
	 * Returns the user profile, or null when there is no valid session.
	 */
	public async restoreSession(): Promise<User | null> {
		const accessToken = await api.refreshAccessToken();
		if (!accessToken) return null;
		try {
			return await this.getMe();
		} catch {
			authTokens.clearTokens();
			return null;
		}
	}

	/**
	 * Log out: revokes the refresh cookie server-side and clears in-memory state.
	 */
	public async logout(): Promise<void> {
		try {
			await api.post<null>(API_ENDPOINTS.AUTH.LOGOUT, undefined, {
				skipAuth: true,
				headers: { [CSRF_HEADER.name]: CSRF_HEADER.value },
			});
		} catch {
			// Even if the server call fails, clear local state.
		} finally {
			authTokens.clearTokens();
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

