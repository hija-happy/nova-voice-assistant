const SUPPORTED_LANGUAGES = new Set(["en-US", "ml-IN", "hi-IN"]);
const LANGUAGE_CONFIDENCE_THRESHOLD = 0.6;

export function getSelectedResponseLanguage(language) {
  return SUPPORTED_LANGUAGES.has(language) ? language : "en-US";
}

export function detectResponseLanguage(text, fallbackLanguage) {
  const counts = { english: 0, malayalam: 0, hindi: 0 };

  for (const character of text) {
    if (/[A-Za-z]/u.test(character)) counts.english += 1;
    else if (/[\u0D00-\u0D7F]/u.test(character)) counts.malayalam += 1;
    else if (/[\u0900-\u097F]/u.test(character)) counts.hindi += 1;
  }

  const total = counts.english + counts.malayalam + counts.hindi;
  if (total > 0) {
    const [detectedLanguage, count] = Object.entries(counts).sort(
      ([, firstCount], [, secondCount]) => secondCount - firstCount
    )[0];
    if (count / total >= LANGUAGE_CONFIDENCE_THRESHOLD) {
      if (detectedLanguage === "malayalam") return "ml-IN";
      if (detectedLanguage === "hindi") return "hi-IN";
      if (detectedLanguage === "english" && fallbackLanguage === "en-US") {
        return "en-US";
      }
    }
  }

  return getSelectedResponseLanguage(fallbackLanguage);
}

export function getLanguageInstruction(language) {
  if (language === "ml-IN") return "Answer in Malayalam.";
  if (language === "hi-IN") return "Answer in Hindi.";
  return "Answer in English.";
}
