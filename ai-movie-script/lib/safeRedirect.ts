/**
 * Where to send the user after signing in or up, taken from the `redirect` query parameter.
 *
 * Only a path on this site is accepted. Anything that a browser could read as another site is
 * replaced by the fallback: "//host", "/\host", tabs or line breaks (browsers remove them, so
 * "/\t/host" becomes "//host"), encoded forms of those, and full URLs.
 */
export const DEFAULT_REDIRECT = "/movies";

const MAX_LENGTH = 2048;
const INTERNAL_ORIGIN = "http://scripta.invalid";

/** Undoes percent-encoding a few times, so "%2F%2F" or "%252F" cannot hide "//". */
function decodeRepeatedly(value: string): string | null {
	let current = value;
	for (let i = 0; i < 3; i++) {
		let next: string;
		try {
			next = decodeURIComponent(current);
		} catch {
			return null;
		}
		if (next === current) return current;
		current = next;
	}
	return current;
}

function looksExternal(value: string): boolean {
	return (
		!value.startsWith("/") ||
		value.startsWith("//") ||
		value.includes("\\") ||
		// Control characters, including tab and line breaks, which browsers strip from URLs.
		/[\u0000-\u001f\u007f]/.test(value)
	);
}

export function safeRedirectPath(raw: string | null | undefined, fallback: string = DEFAULT_REDIRECT): string {
	if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_LENGTH) return fallback;
	const decoded = decodeRepeatedly(raw);
	if (decoded === null || looksExternal(raw) || looksExternal(decoded)) return fallback;

	let url: URL;
	try {
		url = new URL(raw, INTERNAL_ORIGIN);
	} catch {
		return fallback;
	}
	if (url.origin !== INTERNAL_ORIGIN) return fallback;
	return `${url.pathname}${url.search}${url.hash}`;
}
