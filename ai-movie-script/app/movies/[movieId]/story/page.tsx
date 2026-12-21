"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { StoryStep } from "../../../../components/steps/StoryStep";

export default function StoryPage() {
	return (
		<MovieWorkspace
			step="story"
			title="Story"
			intro="Turn your idea into a complete story: logline, synopsis, beginning, middle, ending, theme and setting. Generate it with AI or write it yourself, and edit every part."
		>
			{({ movie, reload, patchMovie }) => <StoryStep movie={movie} reload={reload} patchMovie={patchMovie} />}
		</MovieWorkspace>
	);
}
