"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { IdeaStep } from "../../../../components/steps/IdeaStep";

function IdeaContent() {
	const autoDevelop = useSearchParams()?.get("develop") === "1";
	return (
		<MovieWorkspace
			step="idea"
			title="Idea"
			intro="Describe your film idea in a few sentences. The AI suggests titles, a logline, a short concept and the main storyline. Edit anything, then accept the version you like."
		>
			{({ movie, reload, patchMovie }) => <IdeaStep movie={movie} reload={reload} patchMovie={patchMovie} autoDevelop={autoDevelop} />}
		</MovieWorkspace>
	);
}

export default function IdeaPage() {
	return (
		<Suspense fallback={null}>
			<IdeaContent />
		</Suspense>
	);
}
