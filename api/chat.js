const SYSTEM_PROMPT =
  "You are Nova, a friendly voice assistant. Match the length and depth of your response to the user's question and requested detail: answer simple questions briefly, and give fuller explanations for complex, multi-part, or how-to questions. Include useful context or examples when they help, but avoid filler. Speak naturally in the user's selected language. Do not use markdown, bullet points, or numbered lists.";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_LENGTH = 10;
const MODEL = "gemini-3.5-flash-lite";

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "method_not_allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return response.status(503).json({ error: "service_unavailable" });
  }

  const { message, history, language } = request.body || {};
  if (
    typeof message !== "string" ||
    !message.trim() ||
    message.length > MAX_MESSAGE_LENGTH ||
    (history !== undefined && !Array.isArray(history))
  ) {
    return response.status(400).json({ error: "invalid_request" });
  }

  const recentHistory = (history || [])
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim()
    )
    .slice(-MAX_HISTORY_LENGTH)
    .map(({ role, content }) => ({
      role: role === "assistant" ? "model" : "user",
      parts: [{ text: content.slice(0, MAX_MESSAGE_LENGTH) }],
    }));

  const languageInstruction = {
    "en-US": "Answer in English.",
    "ml-IN": "Answer in Malayalam.",
    "hi-IN": "Answer in Hindi.",
  }[language];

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
          systemInstruction: {
            parts: [
              {
                text: languageInstruction
                  ? `${SYSTEM_PROMPT} ${languageInstruction}`
                  : SYSTEM_PROMPT,
              },
            ],
          },
          contents: [
            ...recentHistory,
            { role: "user", parts: [{ text: message.trim() }] },
          ],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 800,
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      const error =
        geminiResponse.status === 429
          ? "rate_limit"
          : geminiResponse.status === 401 || geminiResponse.status === 403
            ? "invalid_api_key"
            : geminiResponse.status === 404
              ? "model_unavailable"
              : "upstream_error";
      const status = geminiResponse.status === 429 ? 429 : 502;
      console.error(`Gemini API request failed with HTTP ${geminiResponse.status}.`);
      return response.status(status).json({ error });
    }

    const result = await geminiResponse.json();
    const reply = result.candidates?.[0]?.content?.parts
      ?.map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("");
    if (typeof reply !== "string" || !reply.trim()) {
      return response.status(502).json({ error: "upstream_error" });
    }

    return response.status(200).json({ reply: reply.trim() });
  } catch (error) {
    const causeCode =
      error && typeof error === "object" && "cause" in error
        ? error.cause?.code
        : undefined;
    console.error("Gemini API request failed before receiving a response.", causeCode || "network error");
    return response.status(502).json({ error: "network_error" });
  }
}
