"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FiDownload } from "react-icons/fi";
import { Movie } from "../../types/movie";
import { ExportFormat, MainScreenplayResponse } from "../../types/screenplay";
import { screenplayService } from "../../services/screenplayService";
import { triggerFileDownload } from "../../lib/download";
import { errorMessage } from "../../hooks/useProposal";
import { Notice } from "../ui/Notice";

const FORMATS: Array<{ format: ExportFormat; label: string; hint: string }> = [
	{ format: "pdf", label: "PDF", hint: "Standard screenplay layout, ready to read or print" },
	{ format: "docx", label: "Word (DOCX)", hint: "Editable in Word or Google Docs" },
	{ format: "txt", label: "Plain text (TXT)", hint: "Works with any screenwriting app" },
];

function fileName(title: string, format: ExportFormat) {
	const safe = title.replace(/[^a-zA-Z0-9 _-]/g, "").trim().replace(/\s+/g, "_") || "screenplay";
	return `${safe}.${format}`;
}

export function ExportStep({ movie }: { movie: Movie }) {
	const [data, setData] = useState<MainScreenplayResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const [includeTitlePage, setIncludeTitlePage] = useState(true);
	const [busy, setBusy] = useState<ExportFormat | null>(null);
	const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

	useEffect(() => {
		screenplayService
			.getMainScreenplay(movie.id)
			.then(setData)
			.catch((err) => setMessage({ type: "error", text: errorMessage(err) }))
			.finally(() => setLoading(false));
	}, [movie.id]);

	const download = async (format: ExportFormat) => {
		if (!data?.screenplay) return;
		setBusy(format);
		setMessage(null);
		try {
			const blob = await screenplayService.exportScreenplay(data.screenplay.id, format, { includeTitlePage });
			triggerFileDownload(blob, fileName(movie.title, format));
			setMessage({ type: "success", text: `${format.toUpperCase()} downloaded.` });
		} catch (err) {
			setMessage({ type: "error", text: errorMessage(err, "The export failed. Please try again.") });
		} finally {
			setBusy(null);
		}
	};

	if (loading) {
		return (
			<div className="ff-card-soft ff-row">
				<span className="ff-spinner" style={{ color: "#d97706" }} /> Preparing your screenplay…
			</div>
		);
	}

	const total = movie.workflow?.scenesTotal ?? 0;
	const written = movie.workflow?.scenesWritten ?? 0;
	const content = data?.screenplay?.content?.trim() ?? "";

	if (!content) {
		return (
			<div className="ff-empty">
				<strong>Nothing to export yet</strong>
				Write at least one scene on the Screenplay step.
				<div style={{ marginTop: 14 }}>
					<Link href={`/movies/${movie.id}/screenplay`} className="ff-btn ff-btn-primary">
						Go to Screenplay
					</Link>
				</div>
			</div>
		);
	}

	return (
		<div className="ff-stack">
			{message && (
				<Notice type={message.type} onDismiss={() => setMessage(null)}>
					{message.text}
				</Notice>
			)}
			{total > 0 && written < total && (
				<Notice type="warning">
					{written} of {total} scenes are written. Only written scenes are included.{" "}
					<Link href={`/movies/${movie.id}/screenplay`} style={{ fontWeight: 600, textDecoration: "underline" }}>
						Finish the screenplay
					</Link>
				</Notice>
			)}
			{data?.legacyContent && <Notice type="info">This export uses screenplay text written before scene-by-scene editing.</Notice>}

			<div className="ff-card ff-stack">
				<label className="ff-row" style={{ gap: 8 }}>
					<input type="checkbox" checked={includeTitlePage} onChange={(e) => setIncludeTitlePage(e.target.checked)} />
					Include a title page
				</label>
				<div className="ff-char-grid">
					{FORMATS.map((f) => (
						<button
							key={f.format}
							type="button"
							className="ff-btn ff-btn-secondary"
							style={{ flexDirection: "column", alignItems: "flex-start", padding: 16, whiteSpace: "normal", textAlign: "left" }}
							onClick={() => download(f.format)}
							disabled={!!busy}
						>
							<span className="ff-row" style={{ gap: 8 }}>
								{busy === f.format ? <span className="ff-spinner" /> : <FiDownload />}
								<strong>Download {f.label}</strong>
							</span>
							<span className="ff-small ff-muted" style={{ fontWeight: 400 }}>
								{f.hint}
							</span>
						</button>
					))}
				</div>
			</div>

			<div className="ff-stack" style={{ gap: 8 }}>
				<h3 className="ff-h3">Preview</h3>
				<pre className="ff-preview ff-screenplay-text">{content}</pre>
			</div>
		</div>
	);
}
