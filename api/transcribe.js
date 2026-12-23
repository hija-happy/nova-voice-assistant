const MODEL = "gemini-3.5-flash-lite";
const MAX_AUDIO_BASE64_LENGTH = 4 * 1024 * 1024;
const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
  "audio/aac",
]);
const LANGUAGE_LABELS = {
  "en-US": "English",
  "ml-IN": "Malayalam",
  "hi-IN": "Hindi",
};

function getErrorForStatus(status) {
  return status === 429
    ? "rate_limit"
    : status === 401 || status === 403
      ? "invalid_api_key"
      : status === 404
        ? "model_unavailable"
        : "upstream_error";
}

function normalizeAudioMimeType(mimeType) {
  if (typeof mimeType !== "string") return "";
  const baseType = mimeType.split(";")[0].trim().toLowerCase();
  return ALLOWED_AUDIO_MIME_TYPES.has(baseType) ? baseType : "";
}

function getGeminiText(payload) {
  return (
    payload?.candidates?.[0]?.content?.parts
      ?.map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim() || ""
  );
}

/**
 * Transcribe base64-encoded user speech audio using Gemini multimodal input.
 */
export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "method_not_allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return response.status(503).json({ error: "service_unavailable" });
  }

  let parsedBody = request.body;
  if (typeof parsedBody === "string") {
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      return response.status(400).json({ error: "invalid_request" });
    }
  }

  const { audioBase64, mimeType, language } = parsedBody || {};
  const normalizedMimeType = normalizeAudioMimeType(mimeType);
  if (
    typeof audioBase64 !== "string" ||
    !audioBase64.trim() ||
    audioBase64.length > MAX_AUDIO_BASE64_LENGTH ||
    !normalizedMimeType
  ) {
    return response.status(400).json({ error: "invalid_request" });
  }

  const languageLabel = LANGUAGE_LABELS[language] || "the spoken language";
  const prompt = `Transcribe the spoken audio accurately in ${languageLabel}. Return only the exact transcription text with no commentary, quotes, or formatting. If there is only silence or no intelligible speech, return an empty string.`;

  const abortController = new AbortController();
  const abortOnClose = () => {
    if (!response.writableEnded) abortController.abort();
  };
  response.on?.("close", abortOnClose);

  try {
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: normalizedMimeType,
                    data: audioBase64.trim(),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 500,
          },
        }),
        signal: abortController.signal,
      }
    );

    if (!geminiResponse.ok) {
      const error = getErrorForStatus(geminiResponse.status);
      const status = geminiResponse.status === 429 ? 429 : 502;
      console.error(`Gemini transcribe failed with HTTP ${geminiResponse.status}.`);
      return response.status(status).json({ error });
    }

    const data = await geminiResponse.json().catch(() => null);
    if (!data) {
      return response.status(502).json({ error: "upstream_error" });
    }

    const transcript = getGeminiText(data);
    if (!transcript) {
      return response.status(422).json({ error: "empty_transcript" });
    }

    return response.status(200).json({ transcript });
  } catch (error) {
    if (abortController.signal.aborted) return;
    const causeCode =
      error && typeof error === "object" && "cause" in error
        ? error.cause?.code
        : undefined;
    console.error("Gemini transcribe request failed.", causeCode || "network error");
    return response.status(502).json({ error: "network_error" });
  } finally {
    response.off?.("close", abortOnClose);
    response.removeListener?.("close", abortOnClose);
  }
}
