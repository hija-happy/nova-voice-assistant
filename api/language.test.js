import assert from "node:assert/strict";
import { test } from "node:test";
import {
  detectResponseLanguage,
  getLanguageInstruction,
  getSelectedResponseLanguage,
} from "./language.js";

test("detects English, Malayalam, and Hindi when their scripts are clear", () => {
  assert.equal(detectResponseLanguage("Good morning, how can I help?", "en-US"), "en-US");
  assert.equal(detectResponseLanguage("സുഖമാണോ, ഞാൻ സഹായിക്കട്ടെ?", "en-US"), "ml-IN");
  assert.equal(detectResponseLanguage("नमस्ते, मैं आपकी मदद कर सकता हूँ।", "en-US"), "hi-IN");
});

test("uses the selected language when the message language is ambiguous", () => {
  assert.equal(detectResponseLanguage("What does നമസ്കാരം mean?", "en-US"), "en-US");
  assert.equal(detectResponseLanguage("Namasukaaram, how are you?", "ml-IN"), "ml-IN");
  assert.equal(detectResponseLanguage("12345 🌟", "ml-IN"), "ml-IN");
  assert.equal(detectResponseLanguage("12345 🌟", "unsupported"), "en-US");
});

test("provides an instruction for each supported response language", () => {
  assert.equal(getLanguageInstruction("en-US"), "Answer in English.");
  assert.equal(getLanguageInstruction("ml-IN"), "Answer in Malayalam.");
  assert.equal(getLanguageInstruction("hi-IN"), "Answer in Hindi.");
  assert.equal(getSelectedResponseLanguage("hi-IN"), "hi-IN");
  assert.equal(getSelectedResponseLanguage("unsupported"), "en-US");
});
