"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { IdeaStep } from "../../../../components/steps/IdeaStep";

export default function IdeaPage() {
	return (
		<MovieWorkspace
			step="idea"
			title="Idea"
			intro="Describe your film idea in a few sentences. It saves as you type. Ask Scripta AI in the chat to develop it, then use the suggestions you like."
		>
			{({ movie, reload, patchMovie }) => <IdeaStep movie={movie} reload={reload} patchMovie={patchMovie} />}
		</MovieWorkspace>
	);
}
