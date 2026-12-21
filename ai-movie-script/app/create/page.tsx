"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { movieService } from "../../services/movieService";
import { movieStore } from "../../store/movieStore";
import { useDraft } from "../../lib/drafts";
import { FiAlertCircle, FiLoader } from "react-icons/fi";

const genres = [
	"Drama",
	"Comedy",
	"Action",
	"Romance",
	"Thriller",
	"Horror",
	"Sci-Fi",
	"Adventure",
	"Mystery",
];

const feelings = [
	"Emotional",
	"Funny",
	"Dark",
	"Inspirational",
	"Suspenseful",
	"Realistic",
];

export default function CreateMoviePage() {
	const router = useRouter();
	// Remembered until the movie is created, so leaving this page does not lose the idea.
	const [draft, setDraft] = useDraft<{ title: string; idea: string }>("new-movie");
	const { title, idea } = draft ?? { title: "", idea: "" };
	const [selectedGenre, setSelectedGenre] = useState("Drama");
	const [selectedFeeling, setSelectedFeeling] = useState("Suspenseful");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	/**
	 * Step 1 starts here. "Create & develop with AI" opens the Idea step and starts AI
	 * development straight away; "Create without AI" just opens the Idea step.
	 */
	const create = async (develop: boolean) => {
		setError(null);
		if (idea.trim().length < 3) {
			setError("Please describe your movie idea in a sentence or two.");
			return;
		}

		setIsSubmitting(true);
		try {
			const createdMovie = await movieService.createMovie({
				title: title.trim() || "Untitled Movie",
				originalIdea: idea.trim(),
				genre: selectedGenre || undefined,
				tone: selectedFeeling || undefined,
				language: "en",
			});
			movieStore.addMovie(createdMovie);
			setDraft(null);
			router.push(`/movies/${createdMovie.id}/idea${develop ? "?develop=1" : ""}`);
		} catch (err: unknown) {
			setError(err instanceof Error ? err.message : "Could not create the movie. Please check your connection and try again.");
			setIsSubmitting(false);
		}
	};

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		void create(true);
	};

	return (
		<div className="create-container">
			<div className="create-inner">
				{/* Left Form Content */}
				<div className="create-form-column">
					<header className="create-header">
						<h1 className="create-title">Let&apos;s create your movie.</h1>
						<p className="create-subtitle">
							Don&apos;t worry about getting everything right. Start with your idea.
						</p>
					</header>

					{error && (
						<div
							style={{
								background: "#fef2f2",
								border: "1px solid #fecaca",
								color: "#991b1b",
								padding: "12px 16px",
								borderRadius: "10px",
								marginBottom: "18px",
								display: "flex",
								alignItems: "center",
								gap: "10px",
								fontSize: "13.5px",
							}}
						>
							<FiAlertCircle size={17} style={{ flexShrink: 0 }} />
							<span>{error}</span>
						</div>
					)}

					<form onSubmit={handleSubmit} className="create-form">
						{/* Movie Title */}
						<div className="create-field">
							<label htmlFor="movie-title" className="create-label">
								Movie title <span style={{ fontWeight: 400, color: "#64748b" }}>(optional, the AI can suggest one)</span>
							</label>
							<div className="create-input-wrap">
								<input
									id="movie-title"
									type="text"
									placeholder="Example: The Last Signal"
									value={title}
									onChange={(e) => setDraft({ title: e.target.value, idea })}
									className="create-input"
									maxLength={255}
									disabled={isSubmitting}
								/>
							</div>
						</div>

						{/* Movie Idea Input */}
						<div className="create-field">
							<label htmlFor="movie-idea" className="create-label">
								What&apos;s your movie idea?
							</label>
							<div className="create-input-wrap">
								<textarea
									id="movie-idea"
									rows={3}
									placeholder="Example: A lone radio astronomer in the hills of Rwanda intercepts an encrypted transmission that predicts events moments before they happen..."
									value={idea}
									onChange={(e) => setDraft({ title, idea: e.target.value })}
									className="create-input"
									style={{ resize: "vertical", fontFamily: "inherit", minHeight: "84px" }}
									required
									disabled={isSubmitting}
								/>
							</div>
						</div>

						{/* Kind of movie (Genre) */}
						<div className="create-field">
							<label className="create-label">
								What kind of movie is it?
							</label>
							<div className="create-pills-row">
								{genres.map((genre) => {
									const isSelected = selectedGenre === genre;
									return (
										<button
											type="button"
											key={genre}
											className={`create-pill${isSelected ? " active" : ""}`}
											onClick={() => setSelectedGenre(genre)}
											disabled={isSubmitting}
										>
											{genre}
										</button>
									);
								})}
							</div>
						</div>

						{/* Feeling / Mood */}
						<div className="create-field">
							<label className="create-label">
								What feeling should the movie have?
							</label>
							<div className="create-pills-row">
								{feelings.map((feeling) => {
									const isSelected = selectedFeeling === feeling;
									return (
										<button
											type="button"
											key={feeling}
											className={`create-pill${isSelected ? " active" : ""}`}
											onClick={() =>
												setSelectedFeeling(isSelected ? "" : feeling)
											}
											disabled={isSubmitting}
										>
											{feeling}
										</button>
									);
								})}
							</div>
						</div>

						{/* Action Button */}
						<div className="create-actions" style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
							<button
								type="submit"
								className="create-submit-btn"
								disabled={isSubmitting}
								style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: isSubmitting ? "not-allowed" : "pointer" }}
							>
								{isSubmitting ? (
									<>
										<FiLoader className="spin" size={17} />
										<span>Creating your movie…</span>
									</>
								) : (
									<>
										<span>Create &amp; develop with AI</span>
										<span className="create-btn-arrow">→</span>
									</>
								)}
							</button>
							<button type="button" className="ff-btn ff-btn-secondary" onClick={() => create(false)} disabled={isSubmitting}>
								Create without AI
							</button>
						</div>
					</form>
				</div>

				{/* Right Graphic Artwork */}
				<div className="create-artwork-column">
					<div className="create-artwork-blend" />
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src="/images/create-idea-bulb.jpg"
						alt="Lightbulb on cinema film strip"
						className="create-artwork-img"
					/>
				</div>
			</div>
		</div>
	);
}
