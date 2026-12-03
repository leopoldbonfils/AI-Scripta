"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { useParams } from "next/navigation";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import { useMovie } from "../../hooks/useMovie";
import { Movie, WorkflowStep } from "../../types/movie";
import { MovieHeader, WORKFLOW_STEPS } from "./MovieHeader";
import { Notice } from "../ui/Notice";

export interface StepContext {
	movie: Movie;
	/** Refreshes movie data in place after a change. */
	reload: () => Promise<void>;
}

interface MovieWorkspaceProps {
	step: WorkflowStep;
	title: string;
	intro: ReactNode;
	children: (ctx: StepContext) => ReactNode;
}

/**
 * Shared shell for the six workflow steps: loads the movie, shows the header with
 * step navigation, a one-line explanation of the step, and Back / Continue buttons.
 */
export function MovieWorkspace({ step, title, intro, children }: MovieWorkspaceProps) {
	const params = useParams();
	const movieId = typeof params?.movieId === "string" ? params.movieId : "";
	const { movie, isLoading, isNotFound, isUnauthorized, error, updateMovie, deleteMovie, reload } = useMovie(movieId);

	if (isLoading && !movie) {
		return (
			<div className="ff-page" aria-busy="true">
				<div className="ff-card-soft ff-row" style={{ marginTop: 32 }}>
					<span className="ff-spinner" style={{ color: "#d97706" }} />
					Loading your movie…
				</div>
			</div>
		);
	}

	if (!movie) {
		return (
			<div className="ff-page">
				<div className="ff-empty" style={{ marginTop: 48 }}>
					<strong>{isNotFound || isUnauthorized ? "Movie not found" : "Could not load this movie"}</strong>
					<p>{isNotFound || isUnauthorized ? "It may have been deleted, or you do not have access." : error}</p>
					<Link href="/movies" className="ff-btn ff-btn-secondary">
						Back to Movies
					</Link>
				</div>
			</div>
		);
	}

	const index = WORKFLOW_STEPS.findIndex((s) => s.id === step);
	const prev = WORKFLOW_STEPS[index - 1];
	const next = WORKFLOW_STEPS[index + 1];

	return (
		<div>
			<MovieHeader movie={movie} activeStep={step} onUpdate={updateMovie} onDelete={deleteMovie} />
			<div className="ff-page">
				<div className="ff-stack" style={{ gap: 6, marginBottom: 18 }}>
					<h2 className="ff-h2">
						Step {index + 1}: {title}
					</h2>
					<p className="ff-intro">{intro}</p>
				</div>

				{/* A refresh after a change failed: say so instead of silently showing old data. */}
				{error && (
					<div style={{ marginBottom: 16 }}>
						<Notice type="warning">
							Could not refresh this movie: {error} What you see may be out of date.{" "}
							<button type="button" className="ff-btn ff-btn-ghost ff-btn-sm" onClick={() => void reload()}>
								Retry
							</button>
						</Notice>
					</div>
				)}

				{children({ movie, reload })}

				<nav className="ff-step-footer" aria-label="Step navigation">
					{prev ? (
						<Link href={`/movies/${movie.id}/${prev.id}`} className="ff-btn ff-btn-secondary">
							<FiArrowLeft /> {prev.label}
						</Link>
					) : (
						<span />
					)}
					{next && (
						<Link href={`/movies/${movie.id}/${next.id}`} className="ff-btn ff-btn-primary">
							Continue to {next.label} <FiArrowRight />
						</Link>
					)}
				</nav>
			</div>
		</div>
	);
}
