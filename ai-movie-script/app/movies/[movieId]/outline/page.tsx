"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { OutlineStep } from "../../../../components/steps/OutlineStep";

export default function OutlinePage() {
	return (
		<MovieWorkspace
			step="outline"
			title="Outline"
			intro="Plan the film as acts and scenes: where each scene happens, who is in it, and what happens. Generate an outline with AI, then edit, add, remove or reorder scenes."
		>
			{({ movie, reload, patchMovie }) => <OutlineStep movie={movie} reload={reload} patchMovie={patchMovie} />}
		</MovieWorkspace>
	);
}
