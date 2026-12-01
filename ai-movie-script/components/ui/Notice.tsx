"use client";

import { ReactNode } from "react";

interface NoticeProps {
	type?: "success" | "error" | "info" | "warning";
	children: ReactNode;
	onDismiss?: () => void;
}

/** One consistent way to show success, error and information messages. */
export function Notice({ type = "info", children, onDismiss }: NoticeProps) {
	return (
		<div className={`ff-notice ff-notice-${type}`} role={type === "error" ? "alert" : "status"}>
			<div className="ff-notice-body">{children}</div>
			{onDismiss && (
				<button type="button" className="ff-notice-close" onClick={onDismiss} aria-label="Dismiss message">
					×
				</button>
			)}
		</div>
	);
}
