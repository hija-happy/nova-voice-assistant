export const ERROR_MESSAGES = {
  not_allowed:
    "Microphone access is blocked. Allow microphone access in your browser settings.",
  stt_service_not_allowed:
    "Speech recognition is blocked by this browser. Try Chrome or type your message below.",
  stt_network:
    "Browser voice recognition couldn't reach its speech service. Check your connection, try Chrome, or type your message below.",
  stt_language_unsupported:
    "Voice recognition for the selected language isn't supported in this browser. Try another language or type below.",
  stt_aborted:
    "Voice listening was interrupted. Tap the microphone to try again.",
  no_microphone:
    "I can't access a microphone. Check your device and browser settings.",
  unsupported:
    "Speech recognition is not supported in this browser. Try Chrome on desktop or Android, or type your message below.",
  no_speech: "I didn't catch that. Tap the microphone and try again.",
  api: "I couldn't reach Nova's AI service just now. Please try again.",
  service_unavailable:
    "GEMINI_API_KEY is missing. Add it to .env and restart the local server.",
  invalid_api_key: "Google rejected the API key. Check GEMINI_API_KEY in .env.",
  model_unavailable:
    "The configured Gemini model is unavailable. Try again later.",
  upstream_error:
    "Nova's AI service returned an unexpected response. Please try again.",
  network_error:
    "The server couldn't reach Gemini. Check the connection and try again.",
  rate_limit:
    "Nova is getting a lot of requests. Please wait a moment and try again.",
  network:
    "A network issue interrupted the request. Check your connection and try again.",
  incomplete_stream:
    "The connection ended before Nova finished. The partial reply is shown; please try again.",
  malformed_stream:
    "Nova's response stream was interrupted. Please try again.",
  empty_stream: "Nova didn't return a reply. Please try again.",
  stream_unsupported:
    "This browser can't read streaming replies. Please use a recent browser.",
  speech_unsupported: "Speech output isn't supported in this browser.",
  speech_failed:
    "Nova couldn't speak this reply. Check your browser audio settings.",
  recording_failed:
    "Could not start audio recording. Check your microphone and browser permissions.",
  empty_transcript: "I didn't catch that. Tap the microphone and try again.",
  search_not_configured:
    "Live search isn't configured on this deployment. Add TAVILY_API_KEY or turn off web search.",
  search_unavailable:
    "Live search is temporarily unavailable; this answer may not reflect current information.",
  search_no_results:
    "I couldn't find useful live sources, so this answer may not reflect current information.",
};

/**
 * Map a Web Speech API SpeechRecognitionErrorEvent code to a user-facing message.
 */
export function getSpeechRecognitionErrorMessage(errorCode) {
  switch (errorCode) {
    case "not-allowed":
      return ERROR_MESSAGES.not_allowed;
    case "service-not-allowed":
      return ERROR_MESSAGES.stt_service_not_allowed;
    case "audio-capture":
      return ERROR_MESSAGES.no_microphone;
    case "network":
      return ERROR_MESSAGES.stt_network;
    case "language-not-supported":
      return ERROR_MESSAGES.stt_language_unsupported;
    case "aborted":
      return ERROR_MESSAGES.stt_aborted;
    default:
      return `${ERROR_MESSAGES.network} (STT: ${errorCode || "unknown"})`;
  }
}

/**
 * Map a failed /api/chat fetch or stream error to a user-facing message.
 */
export function getChatRequestErrorMessage(requestError) {
  if (requestError instanceof TypeError) {
    const detail = requestError.message ? ` (${requestError.message})` : "";
    return `${ERROR_MESSAGES.network}${detail}`;
  }
  const code = requestError?.message;
  if (typeof code === "string" && ERROR_MESSAGES[code]) {
    return ERROR_MESSAGES[code];
  }
  if (typeof code === "string" && code.startsWith("http_")) {
    return `${ERROR_MESSAGES.api} (HTTP ${code.slice(5)})`;
  }
  return typeof code === "string" && code
    ? `${ERROR_MESSAGES.api} (${code})`
    : ERROR_MESSAGES.api;
}
