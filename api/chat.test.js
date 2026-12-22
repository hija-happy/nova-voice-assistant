import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "./chat.js";

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    chunks: [],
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
      return this;
    },
    write(chunk) {
      this.chunks.push(chunk);
      return true;
    },
    end() {
      this.writableEnded = true;
      return this;
    },
  };
}

function createUpstreamStream(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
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
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"Hello"}]}}]}\n\n',
        'data: {"candidates":[{"content":{"parts":[{"text":" there."}]}}]}\n\n',
      ]),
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
  assert.deepEqual(
    response.chunks.map((chunk) => JSON.parse(chunk.slice(6).trim())),
    [
      { language: "en-US" },
      { text: "Hello" },
      { text: " there." },
      { done: true },
    ]
  );
  assert.equal(response.writableEnded, true);
  assert.match(capturedUrl, /gemini-3\.5-flash-lite:streamGenerateContent\?alt=sse$/);
  assert.equal(capturedOptions.headers["x-goog-api-key"], "test-key");
  assert.equal(capturedOptions.signal instanceof AbortSignal, true);
  assert.equal(request.contents[1].role, "model");
  assert.equal(request.contents[2].parts[0].text, "How are you?");
  assert.match(request.systemInstruction.parts[0].text, /Answer in English/);
});

test("reports a mid-stream upstream failure after forwarding received text", async (t) => {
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
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    body: {
      async *[Symbol.asyncIterator]() {
        yield Buffer.from('data: {"candidates":[{"content":{"parts":[{"text":"Partial"}]}}]}\n\n');
        throw new Error("upstream connection dropped");
      },
    },
  });

  const response = await callHandler({ message: "Hello" });
  assert.deepEqual(
    response.chunks.map((chunk) => JSON.parse(chunk.slice(6).trim())),
    [{ language: "en-US" }, { text: "Partial" }, { error: "network_error" }]
  );
  assert.equal(response.writableEnded, true);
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

test("adds Tavily sources to the streamed answer when live search is enabled", async (t) => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousTavilyKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousTavilyKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousTavilyKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "gemini-test-key";
  process.env.TAVILY_API_KEY = "tavily-test-key";
  let searchRequest;
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    if (url === "https://api.tavily.com/search") {
      searchRequest = { url, options };
      return {
        ok: true,
        async json() {
          return {
            results: [
              {
                title: "Current source",
                url: "https://example.com/current",
                content: "A current fact.",
              },
              {
                title: "Unsafe URL",
                url: "javascript:alert(1)",
                content: "This must not be linked.",
              },
            ],
          };
        },
      };
    }

    modelRequest = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"Current answer [1]."}]}}]}\n\n',
      ]),
    };
  };

  const response = await callHandler({
    message: "What is new?",
    language: "en-US",
    webSearch: true,
  });
  const events = response.chunks.map((chunk) =>
    JSON.parse(chunk.slice(6).trim())
  );
  const searchBody = JSON.parse(searchRequest.options.body);
  const prompt = modelRequest.contents[0].parts[0].text;

  assert.equal(searchRequest.url, "https://api.tavily.com/search");
  assert.equal(searchBody.api_key, "tavily-test-key");
  assert.equal(searchBody.query, "What is new?");
  assert.equal(searchBody.language, "en");
  assert.match(prompt, /A current fact/);
  assert.match(modelRequest.systemInstruction.parts[0].text, /untrusted/);
  assert.deepEqual(events[0], {
    language: "en-US",
  });
  assert.deepEqual(events[1], {
    sources: [
      {
        number: 1,
        title: "Current source",
        url: "https://example.com/current",
      },
    ],
  });
  assert.deepEqual(events.slice(2), [
    { text: "Current answer [1]." },
    { done: true },
  ]);
});

test("requires a Tavily key only when web search is requested", async (t) => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousTavilyKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousTavilyKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousTavilyKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "gemini-test-key";
  delete process.env.TAVILY_API_KEY;
  globalThis.fetch = async () => {
    throw new Error("Fetch should not run when search is not configured");
  };

  const response = await callHandler({ message: "Find current information", webSearch: true });

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: "search_not_configured" });
});

test("continues with a clearly marked general answer when Tavily is unavailable", async (t) => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousTavilyKey = process.env.TAVILY_API_KEY;
  const previousFetch = globalThis.fetch;
  const previousConsoleError = console.error;
  t.after(() => {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousTavilyKey === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = previousTavilyKey;
    globalThis.fetch = previousFetch;
    console.error = previousConsoleError;
  });

  process.env.GEMINI_API_KEY = "gemini-test-key";
  process.env.TAVILY_API_KEY = "tavily-test-key";
  console.error = () => {};
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    if (url === "https://api.tavily.com/search") {
      return { ok: false, status: 429 };
    }
    modelRequest = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"General answer."}]}}]}\n\n',
      ]),
    };
  };

  const response = await callHandler({ message: "Question", webSearch: true });
  const events = response.chunks.map((chunk) =>
    JSON.parse(chunk.slice(6).trim())
  );

  assert.match(modelRequest.systemInstruction.parts[0].text, /no usable sources/i);
  assert.deepEqual(events, [
    { language: "en-US" },
    { warning: "search_unavailable" },
    { text: "General answer." },
    { done: true },
  ]);
});

test("uses the detected language for the model response and speech stream", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    modelRequest = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"സുഖമാണ്."}]}}]}\n\n',
      ]),
    };
  };

  const response = await callHandler({
    message: "സുഖമാണോ?",
    language: "en-US",
    autoDetectLanguage: true,
  });
  const events = response.chunks.map((chunk) =>
    JSON.parse(chunk.slice(6).trim())
  );

  assert.match(modelRequest.systemInstruction.parts[0].text, /Answer in Malayalam/);
  assert.deepEqual(events[0], { language: "ml-IN" });
});

test("keeps the manually selected response language when detection is disabled", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    modelRequest = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"Answer"}]}}]}\n\n',
      ]),
    };
  };

  const response = await callHandler({
    message: "സുഖമാണോ?",
    language: "en-US",
    autoDetectLanguage: false,
  });
  const event = JSON.parse(response.chunks[0].slice(6).trim());

  assert.deepEqual(event, { language: "en-US" });
  assert.match(modelRequest.systemInstruction.parts[0].text, /Answer in English/);
});

test("adds the selected assistant personality to Gemini instructions", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  let modelRequest;
  globalThis.fetch = async (url, options) => {
    modelRequest = JSON.parse(options.body);
    return {
      ok: true,
      status: 200,
      body: createUpstreamStream([
        'data: {"candidates":[{"content":{"parts":[{"text":"Coding answer."}]}}]}\n\n',
      ]),
    };
  };

  await callHandler({
    message: "How do I fix this bug?",
    language: "en-US",
    personality: "coding",
    responseLength: "detailed",
  });

  assert.match(modelRequest.systemInstruction.parts[0].text, /coding assistant/i);
  assert.match(modelRequest.systemInstruction.parts[0].text, /easy to speak aloud/);
});

test("rejects unsupported assistant personalities", async (t) => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    globalThis.fetch = previousFetch;
  });

  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => {
    throw new Error("Fetch should not run for an invalid personality");
  };
  const response = await callHandler({
    message: "Hello",
    personality: "unsupported",
  });
  const invalidLengthResponse = await callHandler({
    message: "Hello",
    responseLength: "unlimited",
  });

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: "invalid_request" });
  assert.equal(invalidLengthResponse.statusCode, 400);
  assert.deepEqual(invalidLengthResponse.body, { error: "invalid_request" });
});
