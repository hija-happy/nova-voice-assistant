export async function consumeChatStream(response, onText, handlers = {}) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("stream_unsupported");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;
  let receivedText = false;

  function processFrame(frame) {
    if (completed) return;

    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) return;
    if (data === "[DONE]") {
      completed = true;
      return;
    }

    let event;
    try {
      event = JSON.parse(data);
    } catch {
      throw new Error("malformed_stream");
    }

    if (typeof event.error === "string") {
      throw new Error(event.error);
    }
    if (typeof event.text === "string" && event.text.length > 0) {
      receivedText = true;
      onText(event.text);
    }
    if (typeof event.language === "string") handlers.onLanguage?.(event.language);
    if (Array.isArray(event.sources)) handlers.onSources?.(event.sources);
    if (typeof event.warning === "string") handlers.onWarning?.(event.warning);
    if (event.done === true) completed = true;
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";
      for (const frame of frames) processFrame(frame);
    }

    buffer += decoder.decode();
    if (buffer.trim()) processFrame(buffer);
    if (!completed) throw new Error("incomplete_stream");
    if (!receivedText) throw new Error("empty_stream");
    return true;
  } finally {
    reader.releaseLock();
  }
}

export function extractCompleteSentences(text) {
  const sentences = [];
  const terminator = /[.!?।]+(?:["'”’)]*)\s+/gu;
  let start = 0;

  for (const match of text.matchAll(terminator)) {
    const end = match.index + match[0].length;
    const sentence = text.slice(start, end).trim();
    if (sentence) sentences.push(sentence);
    start = end;
  }

  return {
    sentences,
    remainder: text.slice(start),
  };
}
