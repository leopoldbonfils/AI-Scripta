/** Simple choices shown to writers. Free text is still accepted everywhere. */
export const GENRES = [
	"Drama",
	"Comedy",
	"Thriller",
	"Action",
	"Romance",
	"Horror",
	"Science Fiction",
	"Fantasy",
	"Mystery",
	"Crime",
	"Family",
	"Documentary-style",
];

export const TONES = [
	"Hopeful",
	"Suspenseful",
	"Dark",
	"Funny",
	"Romantic",
	"Emotional",
	"Inspiring",
	"Tense",
	"Light-hearted",
];

export const TIMES_OF_DAY = ["DAY", "NIGHT", "MORNING", "EVENING", "DAWN", "DUSK"];

/**
 * The movie's writing language: Scripta AI writes every stage and answers in the chat in it.
 * "auto" follows the language the writer is using. The code is stored on the movie.
 */
export const WRITING_LANGUAGES: Array<{ value: string; label: string }> = [
	{ value: "auto", label: "Auto-detect language" },
	{ value: "rw", label: "Kinyarwanda" },
	{ value: "en", label: "English" },
	{ value: "fr", label: "Français" },
	{ value: "sw", label: "Kiswahili" },
	{ value: "rn", label: "Kirundi" },
	{ value: "lg", label: "Luganda" },
	{ value: "am", label: "Amharic" },
	{ value: "so", label: "Somali" },
	{ value: "yo", label: "Yoruba" },
	{ value: "ha", label: "Hausa" },
	{ value: "zu", label: "Zulu" },
	{ value: "ar", label: "العربية (Arabic)" },
	{ value: "es", label: "Español" },
	{ value: "pt", label: "Português" },
	{ value: "de", label: "Deutsch" },
	{ value: "it", label: "Italiano" },
	{ value: "nl", label: "Nederlands" },
	{ value: "tr", label: "Türkçe" },
	{ value: "ru", label: "Русский" },
	{ value: "hi", label: "हिन्दी (Hindi)" },
	{ value: "zh", label: "中文 (Chinese)" },
	{ value: "ja", label: "日本語 (Japanese)" },
	{ value: "ko", label: "한국어 (Korean)" },
];

export const DEFAULT_WRITING_LANGUAGE = "auto";

/** The label for a stored language code (codes not in the list are shown as they are). */
export function writingLanguageLabel(code: string | null | undefined): string {
	return WRITING_LANGUAGES.find((l) => l.value === (code || DEFAULT_WRITING_LANGUAGE))?.label ?? code ?? "";
}
