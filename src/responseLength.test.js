import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_RESPONSE_LENGTH,
  getResponseLengthInstruction,
  isResponseLength,
  RESPONSE_LENGTHS,
} from "./responseLength.js";

test("defines short, balanced, and detailed response preferences", () => {
  assert.equal(DEFAULT_RESPONSE_LENGTH, "balanced");
  assert.deepEqual(
    RESPONSE_LENGTHS.map(({ id }) => id),
    ["short", "balanced", "detailed"]
  );
  assert.equal(new Set(RESPONSE_LENGTHS.map(({ instruction }) => instruction)).size, 3);
  assert.equal(isResponseLength("detailed"), true);
  assert.equal(isResponseLength("unlimited"), false);
});

test("provides spoken-style instructions for each response length", () => {
  assert.match(getResponseLengthInstruction("short"), /one or two short sentences/);
  assert.match(getResponseLengthInstruction("balanced"), /conversational answer/);
  assert.match(getResponseLengthInstruction("detailed"), /easy to speak aloud/);
  assert.equal(
    getResponseLengthInstruction("unsupported"),
    getResponseLengthInstruction(DEFAULT_RESPONSE_LENGTH)
  );
});
