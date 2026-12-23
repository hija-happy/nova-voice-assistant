import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blobToBase64,
  getMicrophoneAccessErrorMessage,
  getSupportedAudioMimeType,
  shouldFallbackFromSpeechError,
} from "./audioRecorder.js";
import { ERROR_MESSAGES } from "./errorMessages.js";

test("shouldFallbackFromSpeechError triggers on network and service-not-allowed", () => {
  assert.equal(shouldFallbackFromSpeechError("network"), true);
  assert.equal(shouldFallbackFromSpeechError("service-not-allowed"), true);
  assert.equal(shouldFallbackFromSpeechError("not-allowed"), false);
  assert.equal(shouldFallbackFromSpeechError("no-speech"), false);
});

test("getSupportedAudioMimeType selects the first supported type", () => {
  const mockRecorder = {
    isTypeSupported(type) {
      return type === "audio/mp4" || type === "audio/ogg";
    },
  };
  assert.equal(getSupportedAudioMimeType(mockRecorder), "audio/mp4");
  assert.equal(getSupportedAudioMimeType({}), "");
});

test("getMicrophoneAccessErrorMessage maps permission and device errors", () => {
  assert.equal(
    getMicrophoneAccessErrorMessage({ name: "NotAllowedError" }, ERROR_MESSAGES),
    ERROR_MESSAGES.not_allowed
  );
  assert.equal(
    getMicrophoneAccessErrorMessage({ name: "NotFoundError" }, ERROR_MESSAGES),
    ERROR_MESSAGES.no_microphone
  );
  assert.equal(
    getMicrophoneAccessErrorMessage({ name: "UnknownError" }, ERROR_MESSAGES),
    ERROR_MESSAGES.recording_failed
  );
});

test("blobToBase64 encodes binary data cleanly", async () => {
  const blob = new Blob([new Uint8Array([78, 79, 86, 65])], { type: "audio/webm" });
  const encoded = await blobToBase64(blob);
  assert.equal(encoded, "Tk9WQQ==");
});
