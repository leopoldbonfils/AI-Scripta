"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { CharactersStep } from "../../../../components/steps/CharactersStep";

export default function CharactersPage() {
	return (
		<MovieWorkspace
			step="characters"
			title="Characters"
			intro="Build your cast. Generate characters that fit your story, add your own, and edit or remove anyone. The AI uses these profiles to keep every scene consistent."
		>
			{({ movie, reload, patchMovie }) => <CharactersStep movie={movie} reload={reload} patchMovie={patchMovie} />}
		</MovieWorkspace>
	);
}
