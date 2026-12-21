"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { ScreenplayStep } from "../../../../components/steps/ScreenplayStep";

export default function ScreenplayPage() {
	return (
		<MovieWorkspace
			step="screenplay"
			title="Screenplay"
			intro="Write each scene in screenplay format. Let the AI write one scene or every empty scene, improve what you have, and review every result before it is added."
		>
			{({ movie, reload, patchMovie }) => <ScreenplayStep movie={movie} reload={reload} patchMovie={patchMovie} />}
		</MovieWorkspace>
	);
}
