"use client";

import { MovieWorkspace } from "../../../../components/movie/MovieWorkspace";
import { ExportStep } from "../../../../components/steps/ExportStep";

export default function ExportPage() {
	return (
		<MovieWorkspace step="export" title="Export" intro="Download your screenplay in professional format as PDF, Word or plain text.">
			{({ movie }) => <ExportStep movie={movie} />}
		</MovieWorkspace>
	);
}
