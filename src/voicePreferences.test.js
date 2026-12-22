import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_VOICE_PREFERENCES,
  loadVoicePreferences,
  saveVoicePreferences,
  VOICE_PREFERENCES_KEY,
} from "./voicePreferences.js";

function createStorage(initialValue = null) {
  return {
    value: initialValue,
    getItem(key) {
      assert.equal(key, VOICE_PREFERENCES_KEY);
      return this.value;
    },
    setItem(key, value) {
      assert.equal(key, VOICE_PREFERENCES_KEY);
      this.value = value;
    },
  };
}

test("uses defaults when no voice preferences have been saved", () => {
  assert.deepEqual(loadVoicePreferences(createStorage()), DEFAULT_VOICE_PREFERENCES);
});

test("persists valid voice preferences", () => {
  const storage = createStorage();
  const preferences = {
    autoListenEnabled: false,
    voiceURI: "browser-voice",
    rate: 1.25,
    pitch: 0.9,
    volume: 0.7,
  };

  saveVoicePreferences(storage, preferences);

  assert.deepEqual(loadVoicePreferences(storage), preferences);
});

test("rejects malformed or out-of-range voice preferences", () => {
  assert.throws(() => loadVoicePreferences(createStorage("{")), SyntaxError);
  assert.throws(
    () =>
      saveVoicePreferences(createStorage(), {
        ...DEFAULT_VOICE_PREFERENCES,
        volume: 2,
      }),
    /valid voice preferences/
  );
});
