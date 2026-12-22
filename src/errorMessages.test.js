import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ERROR_MESSAGES,
  getChatRequestErrorMessage,
  getSpeechRecognitionErrorMessage,
} from "./errorMessages.js";

test("maps speech recognition errors to specific user-facing messages", () => {
  assert.equal(
    getSpeechRecognitionErrorMessage("not-allowed"),
    ERROR_MESSAGES.not_allowed
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("service-not-allowed"),
    ERROR_MESSAGES.stt_service_not_allowed
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("audio-capture"),
    ERROR_MESSAGES.no_microphone
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("network"),
    ERROR_MESSAGES.stt_network
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("language-not-supported"),
    ERROR_MESSAGES.stt_language_unsupported
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("aborted"),
    ERROR_MESSAGES.stt_aborted
  );
  assert.equal(
    getSpeechRecognitionErrorMessage("unknown-code"),
    `${ERROR_MESSAGES.network} (STT: unknown-code)`
  );
});

test("maps chat request errors to network, known code, or generic API message", () => {
  assert.equal(
    getChatRequestErrorMessage(new TypeError("Failed to fetch")),
    `${ERROR_MESSAGES.network} (Failed to fetch)`
  );
  assert.equal(
    getChatRequestErrorMessage(new Error("rate_limit")),
    ERROR_MESSAGES.rate_limit
  );
  assert.equal(
    getChatRequestErrorMessage(new Error("incomplete_stream")),
    ERROR_MESSAGES.incomplete_stream
  );
  assert.equal(
    getChatRequestErrorMessage(new Error("http_500")),
    `${ERROR_MESSAGES.api} (HTTP 500)`
  );
  assert.equal(
    getChatRequestErrorMessage(new Error("something_unexpected")),
    `${ERROR_MESSAGES.api} (something_unexpected)`
  );
});
