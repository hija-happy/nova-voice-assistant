import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PERSONALITY,
  getPersonalityInstruction,
  isPersonality,
  PERSONALITIES,
} from "./personality.js";

test("defines four distinct supported assistant personalities", () => {
  assert.equal(DEFAULT_PERSONALITY, "general");
  assert.deepEqual(
    PERSONALITIES.map(({ id }) => id),
    ["general", "coding", "tutor", "professional"]
  );
  assert.equal(new Set(PERSONALITIES.map(({ instruction }) => instruction)).size, 4);
  assert.equal(isPersonality("coding"), true);
  assert.equal(isPersonality("unknown"), false);
});

test("returns the selected personality instruction and defaults safely", () => {
  assert.match(getPersonalityInstruction("coding"), /coding assistant/i);
  assert.match(getPersonalityInstruction("tutor"), /learning tutor/i);
  assert.match(getPersonalityInstruction("professional"), /professional assistant/i);
  assert.equal(
    getPersonalityInstruction("unknown"),
    getPersonalityInstruction(DEFAULT_PERSONALITY)
  );
});
