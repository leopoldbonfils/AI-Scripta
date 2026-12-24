export const IDEA_PAGE_BREAK = "\u2063";

export function splitIdeaPages(content: string): string[] {
	const pages = content.split(IDEA_PAGE_BREAK);
	return pages.map((page, index) => {
		let text = page;
		if (index > 0) text = text.replace(/^\n/, "");
		if (index < pages.length - 1) text = text.replace(/\n$/, "");
		return text;
	});
}

export function joinIdeaPages(pages: string[]): string {
	return pages.map((page, index) => `${page}${index < pages.length - 1 ? `\n${IDEA_PAGE_BREAK}\n` : ""}`).join("");
}

export function formatIdeaPages(content: string): string {
	return splitIdeaPages(content).join("\n\n");
}
