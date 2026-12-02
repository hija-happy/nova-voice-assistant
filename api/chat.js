const SYSTEM_PROMPT =
  "You are Nova, a friendly and concise voice assistant. Reply in short, natural, spoken-style sentences in the user's selected language. Do not use markdown, bullet points, or numbered lists.";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_LENGTH = 10;

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "method_not_allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY;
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
      role,
      content: content.slice(0, MAX_MESSAGE_LENGTH),
    }));

  const languageInstruction = {
    "en-US": "Answer in English.",
    "ml-IN": "Answer in Malayalam.",
    "hi-IN": "Answer in Hindi.",
  }[language];

  try {
    const groqResponse = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            {
              role: "system",
              content: languageInstruction
                ? `${SYSTEM_PROMPT} ${languageInstruction}`
                : SYSTEM_PROMPT,
            },
            ...recentHistory,
            { role: "user", content: message.trim() },
          ],
          temperature: 0.7,
          max_tokens: 300,
        }),
      }
    );

    if (!groqResponse.ok) {
      const status = groqResponse.status === 429 ? 429 : 502;
      return response.status(status).json({
        error: status === 429 ? "rate_limit" : "upstream_error",
      });
    }

    const result = await groqResponse.json();
    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return response.status(502).json({ error: "upstream_error" });
    }

    return response.status(200).json({ reply: reply.trim() });
  } catch {
    return response.status(502).json({ error: "upstream_error" });
  }
}
