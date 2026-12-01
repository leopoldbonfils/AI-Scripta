"use client";

import { ReactNode } from "react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
	isOpen: boolean;
	title: string;
	children: ReactNode;
	confirmLabel?: string;
	cancelLabel?: string;
	danger?: boolean;
	busy?: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

/** Simple confirmation for anything that replaces or deletes the user's work. */
export function ConfirmDialog({
	isOpen,
	title,
	children,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	danger = false,
	busy = false,
	onConfirm,
	onCancel,
}: ConfirmDialogProps) {
	return (
		<Modal
			isOpen={isOpen}
			onClose={() => {
				if (!busy) onCancel();
			}}
			title={title}
			footer={
				<>
					<button type="button" className="ff-btn ff-btn-secondary" onClick={onCancel} disabled={busy}>
						{cancelLabel}
					</button>
					<button
						type="button"
						className={`ff-btn ${danger ? "ff-btn-danger-solid" : "ff-btn-primary"}`}
						onClick={onConfirm}
						disabled={busy}
					>
						{busy && <span className="ff-spinner" />}
						{confirmLabel}
					</button>
				</>
			}
		>
			<div style={{ fontSize: 14, lineHeight: 1.55, color: "#334155" }}>{children}</div>
		</Modal>
	);
}
