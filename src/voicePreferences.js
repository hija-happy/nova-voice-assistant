export const VOICE_PREFERENCES_KEY = "nova-voice-preferences-v1";

const SUPPORTED_PREFERENCE_LANGUAGES = new Set(["en-US", "ml-IN", "hi-IN"]);

export const DEFAULT_VOICE_PREFERENCES = {
  autoListenEnabled: true,
  bargeInEnabled: false,
  voiceURI: "",
  rate: 1,
  pitch: 1,
  volume: 1,
  language: "en-US",
  autoDetectLanguage: true,
  webSearchEnabled: false,
  silenceDelayMs: 1000,
};

function isValidPreferences(preferences) {
  return (
    preferences !== null &&
    typeof preferences === "object" &&
    typeof preferences.autoListenEnabled === "boolean" &&
    typeof preferences.bargeInEnabled === "boolean" &&
    typeof preferences.voiceURI === "string" &&
    Number.isFinite(preferences.rate) &&
    preferences.rate >= 0.5 &&
    preferences.rate <= 2 &&
    Number.isFinite(preferences.pitch) &&
    preferences.pitch >= 0 &&
    preferences.pitch <= 2 &&
    Number.isFinite(preferences.volume) &&
    preferences.volume >= 0 &&
    preferences.volume <= 1 &&
    SUPPORTED_PREFERENCE_LANGUAGES.has(preferences.language) &&
    typeof preferences.autoDetectLanguage === "boolean" &&
    typeof preferences.webSearchEnabled === "boolean" &&
    Number.isFinite(preferences.silenceDelayMs) &&
    preferences.silenceDelayMs >= 500 &&
    preferences.silenceDelayMs <= 3000
  );
}

export function loadVoicePreferences(storage) {
  const savedPreferences = storage.getItem(VOICE_PREFERENCES_KEY);
  if (savedPreferences === null) return { ...DEFAULT_VOICE_PREFERENCES };

  const parsed = JSON.parse(savedPreferences);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Saved voice preferences have an invalid format.");
  }

  const preferences = {
    ...DEFAULT_VOICE_PREFERENCES,
    ...parsed,
  };
  if (!isValidPreferences(preferences)) {
    throw new Error("Saved voice preferences have an invalid format.");
  }
  return preferences;
}

export function saveVoicePreferences(storage, preferences) {
  if (
    preferences === null ||
    typeof preferences !== "object" ||
    Array.isArray(preferences)
  ) {
    throw new TypeError("Only valid voice preferences can be saved.");
  }
  const normalized = {
    ...DEFAULT_VOICE_PREFERENCES,
    ...preferences,
  };
  if (!isValidPreferences(normalized)) {
    throw new TypeError("Only valid voice preferences can be saved.");
  }
  storage.setItem(VOICE_PREFERENCES_KEY, JSON.stringify(normalized));
}
