import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "./transcribe.js";

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    writableEnded: false,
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
      this.writableEnded = true;
      return this;
    },
  };
}

test("transcribe rejects non-POST methods", async () => {
  const response = createResponse();
  await handler({ method: "GET" }, response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "POST");
  assert.deepEqual(response.body, { error: "method_not_allowed" });
});

test("transcribe rejects requests when GEMINI_API_KEY is missing", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  });

  delete process.env.GEMINI_API_KEY;
  const response = createResponse();
  await handler(
    { method: "POST", body: { audioBase64: "AAAA", mimeType: "audio/webm" } },
    response
  );
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: "service_unavailable" });
});

test("transcribe validates audioBase64 and mimeType", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  });
  process.env.GEMINI_API_KEY = "test-key";

  const badMime = createResponse();
  await handler(
    { method: "POST", body: { audioBase64: "AAAA", mimeType: "text/plain" } },
    badMime
  );
  assert.equal(badMime.statusCode, 400);
  assert.deepEqual(badMime.body, { error: "invalid_request" });

  const emptyAudio = createResponse();
  await handler(
    { method: "POST", body: { audioBase64: "   ", mimeType: "audio/webm" } },
    emptyAudio
  );
  assert.equal(emptyAudio.statusCode, 400);
  assert.deepEqual(emptyAudio.body, { error: "invalid_request" });
});

test("transcribe sends normalized mimeType and returns transcript", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  let capturedBody;
  globalThis.fetch = async (_url, options) => {
    capturedBody = JSON.parse(options.body);
    return {
      ok: true,
      async json() {
        return {
          candidates: [{ content: { parts: [{ text: " Hello Nova " }] } }],
        };
      },
    };
  };

  const response = createResponse();
  await handler(
    {
      method: "POST",
      body: JSON.stringify({
        audioBase64: "ZmFrZWF1ZGlv",
        mimeType: "audio/webm;codecs=opus",
        language: "en-US",
      }),
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { transcript: "Hello Nova" });
  assert.deepEqual(capturedBody.contents[0].parts[1], {
    inlineData: { mimeType: "audio/webm", data: "ZmFrZWF1ZGlv" },
  });
});

test("transcribe returns 422 empty_transcript when Gemini returns empty text", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return { candidates: [{ content: { parts: [{ text: "   " }] } }] };
    },
  });

  const response = createResponse();
  await handler(
    {
      method: "POST",
      body: { audioBase64: "ZmFrZWF1ZGlv", mimeType: "audio/mp4" },
    },
    response
  );

  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.body, { error: "empty_transcript" });
});

test("transcribe maps upstream 429 and network failures", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => ({ ok: false, status: 429 });

  const rateLimited = createResponse();
  await handler(
    { method: "POST", body: { audioBase64: "ZmFrZWF1ZGlv", mimeType: "audio/webm" } },
    rateLimited
  );
  assert.equal(rateLimited.statusCode, 429);
  assert.deepEqual(rateLimited.body, { error: "rate_limit" });

  globalThis.fetch = async () => {
    throw new Error("socket hang up");
  };
  const networkFailed = createResponse();
  await handler(
    { method: "POST", body: { audioBase64: "ZmFrZWF1ZGlv", mimeType: "audio/webm" } },
    networkFailed
  );
  assert.equal(networkFailed.statusCode, 502);
  assert.deepEqual(networkFailed.body, { error: "network_error" });
});
