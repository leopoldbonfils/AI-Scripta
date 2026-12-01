"use client";

import { ReactNode } from "react";
import { FiCheck, FiRefreshCw, FiX } from "react-icons/fi";
import { ProposalStatus } from "../../hooks/useProposal";

interface AIReviewPanelProps {
	title: string;
	description?: ReactNode;
	status: ProposalStatus;
	acceptLabel?: string;
	onAccept: () => void;
	onReject: () => void;
	onRegenerate?: () => void;
	children: ReactNode;
}

/**
 * The one review pattern for every AI result: preview (editable), then
 * Accept / Regenerate / Discard. Nothing is saved until the user accepts.
 */
export function AIReviewPanel({
	title,
	description,
	status,
	acceptLabel = "Accept",
	onAccept,
	onReject,
	onRegenerate,
	children,
}: AIReviewPanelProps) {
	const busy = status !== "idle";
	return (
		<section className="ff-review" aria-label={title}>
			<div className="ff-review-head">
				<div className="ff-stack" style={{ gap: 4 }}>
					<div className="ff-row">
						<span className="ff-badge ff-badge-ai">AI suggestion</span>
						<h3 className="ff-h3">{title}</h3>
					</div>
					<p className="ff-small ff-muted" style={{ margin: 0 }}>
						{description ?? "Review and edit anything below. Nothing is saved until you accept."}
					</p>
				</div>
			</div>

			{children}

			<div className="ff-review-actions">
				<button type="button" className="ff-btn ff-btn-primary" onClick={onAccept} disabled={busy}>
					{status === "applying" ? <span className="ff-spinner" /> : <FiCheck />}
					{acceptLabel}
				</button>
				{onRegenerate && (
					<button type="button" className="ff-btn ff-btn-secondary" onClick={onRegenerate} disabled={busy}>
						{status === "generating" ? <span className="ff-spinner" /> : <FiRefreshCw />}
						Regenerate
					</button>
				)}
				<button type="button" className="ff-btn ff-btn-ghost" onClick={onReject} disabled={busy}>
					{status === "rejecting" ? <span className="ff-spinner" /> : <FiX />}
					Discard
				</button>
			</div>
		</section>
	);
}

/** Loading state shown while the AI works. */
export function AIWorking({ label }: { label: string }) {
	return (
		<div className="ff-card-soft ff-row" role="status" aria-live="polite">
			<span className="ff-spinner" style={{ color: "#d97706" }} />
			<span>{label}</span>
		</div>
	);
}
