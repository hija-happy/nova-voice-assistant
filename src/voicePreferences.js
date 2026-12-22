export const VOICE_PREFERENCES_KEY = "nova-voice-preferences-v1";

export const DEFAULT_VOICE_PREFERENCES = {
  autoListenEnabled: true,
  voiceURI: "",
  rate: 1,
  pitch: 1,
  volume: 1,
};

function isValidPreferences(preferences) {
  return (
    preferences !== null &&
    typeof preferences === "object" &&
    typeof preferences.autoListenEnabled === "boolean" &&
    typeof preferences.voiceURI === "string" &&
    Number.isFinite(preferences.rate) &&
    preferences.rate >= 0.5 &&
    preferences.rate <= 2 &&
    Number.isFinite(preferences.pitch) &&
    preferences.pitch >= 0 &&
    preferences.pitch <= 2 &&
    Number.isFinite(preferences.volume) &&
    preferences.volume >= 0 &&
    preferences.volume <= 1
  );
}

export function loadVoicePreferences(storage) {
  const savedPreferences = storage.getItem(VOICE_PREFERENCES_KEY);
  if (savedPreferences === null) return { ...DEFAULT_VOICE_PREFERENCES };

  const preferences = JSON.parse(savedPreferences);
  if (!isValidPreferences(preferences)) {
    throw new Error("Saved voice preferences have an invalid format.");
  }
  return preferences;
}

export function saveVoicePreferences(storage, preferences) {
  if (!isValidPreferences(preferences)) {
    throw new TypeError("Only valid voice preferences can be saved.");
  }
  storage.setItem(VOICE_PREFERENCES_KEY, JSON.stringify(preferences));
}
