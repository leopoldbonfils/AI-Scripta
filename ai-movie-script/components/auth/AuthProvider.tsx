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
import { authTokens } from "../../lib/auth";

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
		});

		// Initial check: use the in-memory access token if present; otherwise restore the
		// session from the httpOnly refresh cookie so a page reload keeps the user signed in.
		const initAuth = async () => {
			let profile = null;
			try {
				profile = authTokens.getAccessToken()
					? await authService.getMe()
					: await authService.restoreSession();
			} catch {
				profile = null;
			}
			if (isMountedRef.current) {
				setUser(profile);
				setIsAuthenticated(!!profile);
			}

			if (isMountedRef.current) {
				setIsLoading(false);
			}
		};

		initAuth();

		return () => {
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
		await authService.logout();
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
