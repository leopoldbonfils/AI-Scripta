"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMovie } from "../../../hooks/useMovie";
import Link from "next/link";

/** Opening a movie takes the writer straight to their next step. */
export default function MoviePage() {
	const params = useParams();
	const router = useRouter();
	const movieId = typeof params?.movieId === "string" ? params.movieId : "";
	const { movie, isLoading } = useMovie(movieId);

	useEffect(() => {
		if (movie) router.replace(`/movies/${movie.id}/${movie.workflow?.nextStep ?? "idea"}`);
	}, [movie, router]);

	if (!isLoading && !movie) {
		return (
			<div className="ff-page">
				<div className="ff-empty" style={{ marginTop: 48 }}>
					<strong>Movie not found</strong>
					<Link href="/movies" className="ff-btn ff-btn-secondary">
						Back to Movies
					</Link>
				</div>
			</div>
		);
	}

	return (
		<div className="ff-page">
			<div className="ff-card-soft ff-row" style={{ marginTop: 32 }}>
				<span className="ff-spinner" style={{ color: "#d97706" }} /> Opening your movie…
			</div>
		</div>
	);
}
