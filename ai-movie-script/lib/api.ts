/**
 * Scripta — Centralized Fetch-based API Client
 *
 * Capabilities:
 * - Full HTTP verbs: GET, POST, PUT, PATCH, DELETE, and binary blob streams.
 * - Automatic Authorization header injection from in-memory token store.
 * - Centralized JSON parsing, error transformation, and network failure handling.
 * - Concurrency-safe token refresh mutex to prevent duplicate refresh calls.
 * - Infinite refresh loop protection.
 */

import { API_BASE_URL, API_ENDPOINTS, CSRF_HEADER } from "./constants";
import { authTokens } from "./auth";
import { withSessionLock } from "./sessionSync";
import { ApiResponse, ApiErrorResponse, ApiErrorDetail } from "../types/api";
import { AuthTokens } from "../types/user";

export class ApiClientError extends Error {
	public statusCode: number;
	public errors?: ApiErrorDetail[];
	public originalError?: unknown;
	/** Machine-readable backend error code, e.g. "CONFIRM_REPLACE_SCENE". */
	public code?: string;
	public details?: unknown;

	constructor(
		message: string,
		statusCode: number = 500,
		errors?: ApiErrorDetail[],
		originalError?: unknown,
		code?: string,
		details?: unknown
	) {
		super(message);
		this.name = "ApiClientError";
		this.statusCode = statusCode;
		this.errors = errors;
		this.originalError = originalError;
		this.code = code;
		this.details = details;
		Object.setPrototypeOf(this, ApiClientError.prototype);
	}
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
	body?: unknown;
	params?: Record<string, string | number | boolean | undefined | null>;
	skipAuth?: boolean;
	timeoutMs?: number;
	_retry?: boolean;
}

class ApiClient {
	private baseUrl: string;
	private refreshPromise: Promise<string | null> | null = null;

	constructor(baseUrl: string = API_BASE_URL) {
		this.baseUrl = baseUrl.replace(/\/$/, "");
	}

	public getBaseUrl(): string {
		return this.baseUrl;
	}

	/**
	 * Build full URL with query parameters
	 */
	private buildUrl(path: string, params?: Record<string, string | number | boolean | undefined | null>): string {
		const cleanPath = path.startsWith("/") ? path : `/${path}`;
		const url = new URL(`${this.baseUrl}${cleanPath}`);

		if (params) {
			Object.entries(params).forEach(([key, value]) => {
				if (value !== undefined && value !== null && value !== "") {
					url.searchParams.append(key, String(value));
				}
			});
		}

		return url.toString();
	}

	/**
	 * Get a new access token from the httpOnly refresh cookie (shared by concurrent callers).
	 *
	 * Returns null, and clears the session, only when the server says the session is over (401).
	 * Throws on a temporary problem (network, timeout, rate limit, server error): the user stays
	 * signed in and the caller can retry.
	 */
	public async refreshAccessToken(): Promise<string | null> {
		if (this.refreshPromise) {
			return this.refreshPromise;
		}

		// The refresh token lives in an httpOnly cookie that JavaScript cannot read.
		// The custom header is the CSRF guard required by the backend.
		// Tabs share that cookie, so they take turns: each refresh uses the cookie the previous one set.
		this.refreshPromise = withSessionLock(async () => {
			let res: Response;
			try {
				res = await fetch(`${this.baseUrl}${API_ENDPOINTS.AUTH.REFRESH}`, {
					method: "POST",
					credentials: "include",
					headers: {
						Accept: "application/json",
						[CSRF_HEADER.name]: CSRF_HEADER.value,
					},
					// Never hold the lock for longer than this if the server hangs.
					signal: AbortSignal.timeout(15000),
				});
			} catch (err) {
				throw new ApiClientError(
					"Unable to connect to Scripta backend server. Please check your network connection.",
					0,
					undefined,
					err
				);
			}

			// 401 is the server's only "this session is over" answer.
			if (res.status === 401) {
				authTokens.clearTokens();
				return null;
			}
			const json = (await res.json().catch(() => null)) as ApiResponse<AuthTokens> | null;
			if (!res.ok || !json?.success || !json.data?.accessToken) {
				throw new ApiClientError(
					json?.message || "The server is temporarily unavailable. Please try again.",
					res.ok ? 503 : res.status
				);
			}
			authTokens.setTokens(json.data);
			return json.data.accessToken;
		}).finally(() => {
			this.refreshPromise = null;
		});

		return this.refreshPromise;
	}

	/**
	 * Core request executor
	 */
	public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
		const {
			body,
			params,
			skipAuth = false,
			timeoutMs = 65000,
			_retry = false,
			headers: customHeaders,
			signal: callerSignal,
			...fetchOptions
		} = options;

		const url = this.buildUrl(path, params);

		const headers: Record<string, string> = {
			Accept: "application/json",
			...(customHeaders as Record<string, string>),
		};

		// Attach JSON content-type if body is an object and not FormData
		if (body !== undefined && !(body instanceof FormData)) {
			headers["Content-Type"] = "application/json";
		}

		// Inject Authorization Bearer token if not skipped
		if (!skipAuth) {
			const token = authTokens.getAccessToken();
			if (token) {
				headers["Authorization"] = `Bearer ${token}`;
			}
		}

		const abortCtrl = new AbortController();
		let didTimeout = false;
		const timeoutHandle =
			timeoutMs > 0
				? setTimeout(() => {
						didTimeout = true;
						abortCtrl.abort();
				  }, timeoutMs)
				: null;

		const onCallerAbort = () => abortCtrl.abort();
		if (callerSignal) {
			if (callerSignal.aborted) {
				abortCtrl.abort();
			} else {
				callerSignal.addEventListener("abort", onCallerAbort, { once: true });
			}
		}

		let response: Response;
		try {
			response = await fetch(url, {
				...fetchOptions,
				credentials: "include",
				headers,
				signal: abortCtrl.signal,
				body: body !== undefined ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
			});
		} catch (networkError) {
			if (timeoutHandle) clearTimeout(timeoutHandle);
			callerSignal?.removeEventListener("abort", onCallerAbort);
			if (didTimeout) {
				throw new ApiClientError(
					`Request timed out after ${Math.round(timeoutMs / 1000)}s. Please retry.`,
					408,
					undefined,
					networkError
				);
			}
			if (callerSignal?.aborted) {
				throw new ApiClientError("Request was cancelled.", 499, undefined, networkError);
			}
			throw new ApiClientError(
				"Unable to connect to Scripta backend server. Please check your network connection.",
				0,
				undefined,
				networkError
			);
		} finally {
			if (timeoutHandle) clearTimeout(timeoutHandle);
			callerSignal?.removeEventListener("abort", onCallerAbort);
		}

		// Handle 401 Unauthorized with token refresh rotation
		if (response.status === 401 && !skipAuth && !_retry) {
			const isAuthEndpoint =
				path.includes(API_ENDPOINTS.AUTH.LOGIN) ||
				path.includes(API_ENDPOINTS.AUTH.REGISTER) ||
				path.includes(API_ENDPOINTS.AUTH.REFRESH);

			if (!isAuthEndpoint) {
				const newAccessToken = await this.refreshAccessToken();
				if (newAccessToken) {
					// Replay original request with refreshed token
					return this.request<T>(path, {
						...options,
						_retry: true,
					});
				}
			}
		}

		// Parse Response
		const isJson = response.headers.get("content-type")?.includes("application/json");

		if (!response.ok) {
			let errorMessage = `Request failed with status ${response.status}`;
			let errorDetails: ApiErrorDetail[] | undefined;
			let errorCode: string | undefined;
			let errorExtra: unknown;

			if (isJson) {
				try {
					const errorJson = (await response.json()) as ApiErrorResponse;
					errorMessage = errorJson.message || errorMessage;
					errorDetails = errorJson.errors;
					errorCode = errorJson.error?.code || errorJson.code;
					errorExtra = errorJson.error?.details;
				} catch {
					// Fall back to default error message
				}
			} else {
				try {
					const text = await response.text();
					if (text) errorMessage = text;
				} catch {
					// Ignore text read error
				}
			}

			throw new ApiClientError(errorMessage, response.status, errorDetails, undefined, errorCode, errorExtra);
		}

		// Handle 204 No Content
		if (response.status === 204) {
			return null as T;
		}

		if (isJson) {
			const json = (await response.json()) as ApiResponse<T>;
			// Backend standard response envelope unpacks `data`
			if (json && typeof json === "object" && "success" in json) {
				if (!json.success) {
					throw new ApiClientError(json.message || "Operation failed", response.status);
				}
				// If pagination meta is attached at root level, preserve both data and meta
				if (json.meta) {
					return {
						items: json.data,
						meta: json.meta,
					} as unknown as T;
				}
				return json.data;
			}
			return json as unknown as T;
		}

		return (await response.text()) as unknown as T;
	}

	/**
	 * Convenience HTTP Methods
	 */
	public get<T>(path: string, options?: Omit<RequestOptions, "method">): Promise<T> {
		return this.request<T>(path, { ...options, method: "GET" });
	}

	public post<T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">): Promise<T> {
		return this.request<T>(path, { ...options, method: "POST", body });
	}

	public put<T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">): Promise<T> {
		return this.request<T>(path, { ...options, method: "PUT", body });
	}

	public patch<T>(path: string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">): Promise<T> {
		return this.request<T>(path, { ...options, method: "PATCH", body });
	}

	public delete<T>(path: string, options?: Omit<RequestOptions, "method">): Promise<T> {
		return this.request<T>(path, { ...options, method: "DELETE" });
	}

	/**
	 * Binary file downloader for PDF/DOCX/TXT exports
	 */
	public async downloadBlob(
		path: string,
		params?: Record<string, string | number | boolean | undefined | null>,
		_retry = false
	): Promise<Blob> {
		const url = this.buildUrl(path, params);
		const headers: Record<string, string> = {};

		const token = authTokens.getAccessToken();
		if (token) {
			headers["Authorization"] = `Bearer ${token}`;
		}

		let response: Response;
		try {
			response = await fetch(url, {
				method: "GET",
				credentials: "include",
				headers,
			});
		} catch (err) {
			throw new ApiClientError("Network error while downloading file", 0, undefined, err);
		}

		if (response.status === 401 && !_retry) {
			const newToken = await this.refreshAccessToken();
			if (newToken) {
				return this.downloadBlob(path, params, true);
			}
		}

		if (!response.ok) {
			throw new ApiClientError(`File export failed with status ${response.status}`, response.status);
		}

		return await response.blob();
	}
}

export const api = new ApiClient();
