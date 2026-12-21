"use client";

import React, {
	createContext,
	useContext,
	useState,
	useEffect,
	useSyncExternalStore,
	useCallback,
	useRef,
} from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { User, LoginInput, RegisterInput, AuthResponse } from "../../types/user";
import { authService } from "../../services/authService";
import { ApiClientError } from "../../lib/api";
import { authTokens } from "../../lib/auth";
import { discardAutosaves, flushAutosaves } from "../../lib/autosave";
import { claimDrafts, clearDrafts } from "../../lib/drafts";
import { onSessionMessage } from "../../lib/sessionSync";
import { movieStore } from "../../store/movieStore";

interface AuthContextType {
	user: User | null;
	isAuthenticated: boolean;
	isLoading: boolean;
	login: (input: LoginInput) => Promise<AuthResponse>;
	register: (input: RegisterInput) => Promise<AuthResponse>;
	logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Routes that strictly require authentication
// Every app page except the landing page and the sign-in pages requires an account.
const PROTECTED_PREFIXES = ["/movies", "/create", "/account"];

// Auth routes (guests only)
const AUTH_ROUTES = ["/login", "/signup"];

const RESTORE_RETRY_MAX_MS = 15000;

/** Removes one user's data from this tab: unsaved text, drafts and the movie list. */
function forgetUserData() {
	discardAutosaves();
	clearDrafts();
	movieStore.clear();
}

const subscribeToAuth = (onChange: () => void) => authTokens.subscribe(() => onChange());

function AuthProviderInner({ children }: { children: React.ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();

	// Start from the same state the server renders (no user), so hydration matches.
	const [user, setUser] = useState<User | null>(null);
	const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
		authTokens.isAuthenticated()
	);
	const [isLoading, setIsLoading] = useState<boolean>(true);
	const isMountedRef = useRef<boolean>(false);
	/** Whose unsaved text this tab may still hold after the session ended by itself. */
	const lastUserIdRef = useRef<string | null>(null);

	// The profile cached in sessionStorage exists only in the browser. Reading it through
	// useSyncExternalStore (server snapshot: null) keeps hydration consistent and shows the
	// cached name right after hydration, while the session is being restored.
	const cachedUser = useSyncExternalStore(subscribeToAuth, () => authTokens.getCurrentUser(), () => null);

	// Sync with in-memory AuthTokenManager
	useEffect(() => {
		isMountedRef.current = true;

		const unsubscribe = authTokens.subscribe((updatedUser, isAuth) => {
			if (isMountedRef.current) {
				setUser(updatedUser);
				setIsAuthenticated(isAuth);
			}
			if (updatedUser) {
				if (lastUserIdRef.current && lastUserIdRef.current !== updatedUser.id) forgetUserData();
				lastUserIdRef.current = updatedUser.id;
				claimDrafts(updatedUser.id);
			} else if (!isAuth) {
				movieStore.clear();
			}
		});

		// Initial check: use the in-memory access token if present; otherwise restore the
		// session from the httpOnly refresh cookie so a page reload keeps the user signed in.
		let cancelled = false;
		const initAuth = async () => {
			let profile: User | null = null;
			// A temporary problem (server restarting, no network) is not a sign-out: keep trying
			// until the server gives a real answer.
			for (let delay = 1000; ; delay = Math.min(delay * 2, RESTORE_RETRY_MAX_MS)) {
				try {
					profile = authTokens.getAccessToken()
						? await authService.getMe()
						: await authService.restoreSession();
					break;
				} catch (err) {
					if (err instanceof ApiClientError && err.statusCode === 401) break;
				}
				await new Promise((resolve) => setTimeout(resolve, delay));
				if (cancelled) return;
			}
			if (cancelled) return;
			if (isMountedRef.current) {
				setUser(profile);
				setIsAuthenticated(!!profile);
			}

			if (isMountedRef.current) {
				setIsLoading(false);
			}
		};

		initAuth();

		// Another tab signed in or out.
		const stopListening = onSessionMessage(async (message) => {
			if (message.type === "signed-out") {
				// This tab's access token still works for a moment: save open text before it goes.
				const allSaved = !authTokens.isAuthenticated() || (await flushAutosaves());
				authTokens.clearTokens();
				clearDrafts();
				movieStore.clear();
				// Text that could not be saved stays in memory for when the same person signs in again.
				if (allSaved) discardAutosaves();
				return;
			}
			const current = authTokens.getCurrentUser();
			if (authTokens.isAuthenticated() && current?.id === message.userId) return;
			if (authTokens.isAuthenticated()) {
				// Someone else signed in with this browser: this tab must not keep showing the old account.
				await flushAutosaves();
				forgetUserData();
				// A full page load on purpose: it drops everything the old account left in memory.
				// eslint-disable-next-line @next/next/no-location-assign-relative-destination
				window.location.assign("/movies");
				return;
			}
			await authService.restoreSession().catch(() => null);
			void flushAutosaves();
		});

		return () => {
			cancelled = true;
			stopListening();
			isMountedRef.current = false;
			unsubscribe();
		};
	}, []);

	// Route Guarding Logic
	useEffect(() => {
		if (isLoading) return;

		const isProtected = PROTECTED_PREFIXES.some(
			(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
		);

		const isAuthRoute = AUTH_ROUTES.some(
			(route) => pathname === route || pathname.startsWith(`${route}/`)
		);

		if (isProtected && !isAuthenticated) {
			// Save destination to redirect back after successful login
			const query = searchParams ? searchParams.toString() : "";
			const fullPath = query ? `${pathname}?${query}` : pathname;
			const redirectUrl = `/login?redirect=${encodeURIComponent(fullPath)}`;
			router.replace(redirectUrl);
		} else if (isAuthRoute && isAuthenticated) {
			// Prevent authenticated users from staying on /login or /signup
			const redirectParam = searchParams?.get("redirect");
			const destination = redirectParam && redirectParam.startsWith("/") ? redirectParam : "/movies";
			router.replace(destination);
		}
	}, [pathname, isAuthenticated, isLoading, router, searchParams]);

	const login = useCallback(async (input: LoginInput): Promise<AuthResponse> => {
		const response = await authService.login(input);
		setUser(response.user);
		setIsAuthenticated(true);
		void flushAutosaves(); // text typed just before the previous session expired
		return response;
	}, []);

	const register = useCallback(
		async (input: RegisterInput): Promise<AuthResponse> => {
			const response = await authService.register(input);
			setUser(response.user);
			setIsAuthenticated(true);
			return response;
		},
		[]
	);

	const logout = useCallback(async (): Promise<void> => {
		if (
			!(await flushAutosaves()) &&
			!window.confirm("Some of your latest changes could not be saved yet. Log out anyway and lose them?")
		) {
			return;
		}
		await authService.logout();
		forgetUserData();
		setUser(null);
		setIsAuthenticated(false);
		router.replace("/login");
	}, [router]);

	const value: AuthContextType = {
		// Until the session check finishes, show the cached profile; afterwards the verified user.
		user: isLoading ? (user ?? cachedUser) : user,
		isAuthenticated,
		isLoading,
		login,
		register,
		logout,
	};

	return (
		<AuthContext.Provider value={value}>
			{children}
		</AuthContext.Provider>
	);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
	return (
		<React.Suspense fallback={null}>
			<AuthProviderInner>{children}</AuthProviderInner>
		</React.Suspense>
	);
}

export function useAuth(): AuthContextType {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth must be used within an AuthProvider");
	}
	return context;
}
