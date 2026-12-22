import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consumeChatStream,
  extractCompleteSentences,
} from "./chatStream.js";

function createStreamResponse(chunks) {
  const encoder = new TextEncoder();
  return {
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
  };
}

test("parses SSE data split across chunks and returns streamed text", async () => {
  const received = [];
  const sources = [];
  const warnings = [];
  const languages = [];
  const response = createStreamResponse([
    'data: {"language":"ml-IN"}\n\n',
    'data: {"sources":[{"number":1,"title":"Source","url":"https://example.com"}]}\n\n',
    'data: {"warning":"search_unavailable"}\n\n',
    'data: {"text":"Hel',
    'lo"}\r\n\r\n',
    'data: {"text":" there."}\n\n',
    'data: {"done":true}\n\n',
  ]);

  assert.equal(
    await consumeChatStream(
      response,
      (text) => received.push(text),
      {
        onSources: (value) => sources.push(...value),
        onWarning: (value) => warnings.push(value),
        onLanguage: (value) => languages.push(value),
      }
    ),
    true
  );
  assert.deepEqual(received, ["Hello", " there."]);
  assert.deepEqual(sources, [
    { number: 1, title: "Source", url: "https://example.com" },
  ]);
  assert.deepEqual(warnings, ["search_unavailable"]);
  assert.deepEqual(languages, ["ml-IN"]);
});

test("reports incomplete and malformed streams after preserving received text", async () => {
  const received = [];
  const incompleteResponse = createStreamResponse(['data: {"text":"Partial"}\n\n']);

  await assert.rejects(
    consumeChatStream(incompleteResponse, (text) => received.push(text)),
    /incomplete_stream/
  );
  assert.deepEqual(received, ["Partial"]);

  await assert.rejects(
    consumeChatStream(createStreamResponse(["data: {bad}\n\ndata: {\"done\":true}\n\n"]), () => {}),
    /malformed_stream/
  );
});

test("splits completed sentences while retaining a trailing fragment", () => {
  assert.deepEqual(extractCompleteSentences("First answer. Next question? trailing"), {
    sentences: ["First answer.", "Next question?"],
    remainder: "trailing",
  });
});
