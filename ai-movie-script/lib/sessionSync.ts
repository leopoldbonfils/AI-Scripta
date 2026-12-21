/**
 * Scripta — Keeps the browser's tabs in agreement about the session.
 *
 * All tabs share one refresh cookie. The lock makes them use it one at a time; the channel
 * tells the other tabs about sign-in and sign-out. No token is ever sent through the channel.
 */

const LOCK_NAME = "scripta-session";
const CHANNEL_NAME = "scripta-session";

export type SessionMessage = { type: "signed-out" } | { type: "signed-in"; userId: string };

/**
 * Runs `task` while no other tab is changing the session cookie. Where the Web Locks API is
 * missing (old browsers, plain http), the task just runs: the server's short grace period
 * covers tabs that refresh at the same moment.
 */
export function withSessionLock<T>(task: () => Promise<T>): Promise<T> {
	const locks = typeof window !== "undefined" ? window.navigator?.locks : undefined;
	return locks ? (locks.request(LOCK_NAME, task) as Promise<T>) : task();
}

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
	if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
	channel ??= new BroadcastChannel(CHANNEL_NAME);
	return channel;
}

/** Tells the other tabs (never this one). */
export function announceSession(message: SessionMessage): void {
	getChannel()?.postMessage(message);
}

export function onSessionMessage(handler: (message: SessionMessage) => void): () => void {
	const ch = getChannel();
	if (!ch) return () => undefined;
	const listener = (event: MessageEvent<SessionMessage>) => handler(event.data);
	ch.addEventListener("message", listener);
	return () => ch.removeEventListener("message", listener);
}
