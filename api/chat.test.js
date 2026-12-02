import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "./chat.js";

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function callHandler(body, response = createResponse()) {
  await handler({ method: "POST", body }, response);
  return response;
}

test("rejects requests when the Gemini key is missing", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = async () => {
    throw new Error("Fetch should not run without an API key");
  };

  const response = await callHandler({ message: "Hello" });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: "service_unavailable" });
});

test("sends mapped chat history to Gemini and returns its text", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  let capturedUrl;
  let capturedOptions;
  globalThis.fetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Hello" }, { text: " there." }] } }],
      }),
    };
  };

  const response = await callHandler({
    message: "How are you?",
    language: "en-US",
    history: [
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
    ],
  });
  const request = JSON.parse(capturedOptions.body);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { reply: "Hello there." });
  assert.match(capturedUrl, /gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(capturedOptions.headers["x-goog-api-key"], "test-key");
  assert.equal(request.contents[1].role, "model");
  assert.equal(request.contents[2].parts[0].text, "How are you?");
  assert.match(request.systemInstruction.parts[0].text, /Answer in English/);
});

test("reports Gemini rate limits without hiding them as generic failures", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleError = console.error;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
    console.error = previousConsoleError;
  });

  process.env.GEMINI_API_KEY = "test-key";
  console.error = () => {};
  globalThis.fetch = async () => ({ ok: false, status: 429 });

  const response = await callHandler({ message: "Hello" });
  assert.equal(response.statusCode, 429);
  assert.deepEqual(response.body, { error: "rate_limit" });
});
