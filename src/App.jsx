import { useEffect, useRef, useState } from "react";

const LANGUAGES = [
  { code: "en-US", label: "English" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "hi-IN", label: "Hindi" },
];
const SILENCE_SUBMIT_DELAY_MS = 1000;

const ERROR_MESSAGES = {
  not_allowed: "Microphone access is blocked. Allow microphone access in your browser settings.",
  no_microphone: "I can't access a microphone. Check your device and browser settings.",
  unsupported: "Speech recognition is not supported in this browser. Try Chrome on desktop or Android.",
  no_speech: "I didn't catch that. Tap the microphone and try again.",
  api: "I couldn't reach Nova's AI service just now. Please try again.",
  service_unavailable: "GEMINI_API_KEY is missing. Add it to .env and restart the local server.",
  invalid_api_key: "Google rejected the API key. Check GEMINI_API_KEY in .env.",
  model_unavailable: "The configured Gemini model is unavailable. Try again later.",
  network_error: "The local server couldn't reach Gemini. Check the computer's connection and try again.",
  rate_limit: "Nova is getting a lot of requests. Please wait a moment and try again.",
  network: "A network issue interrupted the request. Check your connection and try again.",
};

function getSpeechRecognition() {
  return window.SpeechRecognition || window.webkitSpeechRecognition;
}

function App() {
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [status, setStatus] = useState("idle");
  const [autoListen, setAutoListen] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const recognitionRef = useRef(null);
  const listeningRef = useRef(false);
  const silenceTimeoutRef = useRef(null);
  const submitAfterSilenceRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const recognitionErrorRef = useRef(false);
  const messagesRef = useRef([]);
  const conversationRef = useRef(null);

  function clearSilenceTimeout() {
    if (silenceTimeoutRef.current !== null) {
      window.clearTimeout(silenceTimeoutRef.current);
      silenceTimeoutRef.current = null;
    }
  }

  function setListeningMode(enabled) {
    listeningRef.current = enabled;
    setAutoListen(enabled);
  }

  useEffect(() => {
    messagesRef.current = messages;
    conversationRef.current?.scrollTo({
      top: conversationRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  useEffect(
    () => () => {
      listeningRef.current = false;
      clearSilenceTimeout();
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      }
      window.speechSynthesis?.cancel();
    },
    []
  );

  function appendMessage(message) {
    setMessages((current) => {
      const next = [...current, message];
      messagesRef.current = next;
      return next;
    });
  }

  function speakReply(text) {
    if (!("speechSynthesis" in window)) {
      setStatus("idle");
      if (listeningRef.current) startListening(true);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language.code;
    utterance.onend = () => {
      setStatus("idle");
      if (listeningRef.current) startListening(true);
    };
    utterance.onerror = () => {
      setStatus("idle");
      if (listeningRef.current) startListening(true);
    };
    setStatus("speaking");
    window.speechSynthesis.speak(utterance);
  }

  async function sendMessage(text) {
    const userMessage = { role: "user", content: text };
    const history = messagesRef.current.slice(-10);
    appendMessage(userMessage);
    setStatus("thinking");
    setTranscript("");
    setError("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          language: language.code,
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          response.status === 429 || result.error === "rate_limit"
            ? "rate_limit"
            : ERROR_MESSAGES[result.error]
              ? result.error
              : "api"
        );
      }
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error("api");
      }

      appendMessage({ role: "assistant", content: result.reply.trim() });
      speakReply(result.reply.trim());
    } catch (requestError) {
      const message =
        requestError instanceof TypeError
          ? ERROR_MESSAGES.network
          : ERROR_MESSAGES[requestError.message] || ERROR_MESSAGES.api;
      setError(message);
      setStatus("idle");
      if (listeningRef.current) startListening(true);
    }
  }

  function startListening(preserveError = false) {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      setListeningMode(false);
      setError(ERROR_MESSAGES.unsupported);
      return;
    }
    if (listeningRef.current && recognitionRef.current) return;

    window.speechSynthesis?.cancel();
    if (!preserveError) setError("");
    setTranscript("");
    finalTranscriptRef.current = "";
    recognitionErrorRef.current = false;
    submitAfterSilenceRef.current = false;
    clearSilenceTimeout();
    setListeningMode(true);

    function beginRecognition() {
      if (!listeningRef.current) return;

      const recognition = new SpeechRecognition();
      recognition.lang = language.code;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        let interim = "";
        let hasFinalResult = false;
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result[0].transcript;
          if (result.isFinal) {
            finalTranscriptRef.current += `${text} `;
            hasFinalResult = true;
          } else {
            interim += text;
          }
        }
        setTranscript(`${finalTranscriptRef.current}${interim}`.trim());

        clearSilenceTimeout();
        if (hasFinalResult && !interim.trim()) {
          silenceTimeoutRef.current = window.setTimeout(() => {
            if (!listeningRef.current || recognitionRef.current !== recognition) return;
            submitAfterSilenceRef.current = true;
            recognition.stop();
          }, SILENCE_SUBMIT_DELAY_MS);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech") return;

        recognitionErrorRef.current = true;
        setListeningMode(false);
        clearSilenceTimeout();
        const message =
          event.error === "not-allowed" || event.error === "service-not-allowed"
            ? ERROR_MESSAGES.not_allowed
            : event.error === "audio-capture"
              ? ERROR_MESSAGES.no_microphone
              : ERROR_MESSAGES.network;
        setError(message);
        setStatus("idle");
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        clearSilenceTimeout();
        const spokenText = finalTranscriptRef.current.trim();
        const shouldSubmit = submitAfterSilenceRef.current || Boolean(spokenText);
        submitAfterSilenceRef.current = false;

        if (shouldSubmit && spokenText) {
          finalTranscriptRef.current = "";
          setTranscript("");
          void sendMessage(spokenText);
        } else if (listeningRef.current) {
          beginRecognition();
        } else {
          setTranscript("");
          setStatus("idle");
          if (!recognitionErrorRef.current) setError(ERROR_MESSAGES.no_speech);
        }
      };

      try {
        recognition.start();
        setStatus("listening");
      } catch (startError) {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        setListeningMode(false);
        setStatus("idle");
        setError(ERROR_MESSAGES.network);
        console.error("Speech recognition could not start:", startError);
      }
    }

    beginRecognition();
  }

  function toggleListening() {
    if (status === "thinking") return;
    if (listeningRef.current) {
      setListeningMode(false);
      clearSilenceTimeout();
      submitAfterSilenceRef.current = false;
      recognitionRef.current?.stop();
      return;
    }
    if (status === "speaking") window.speechSynthesis?.cancel();
    startListening();
  }

  function changeLanguage(event) {
    if (recognitionRef.current) {
      setListeningMode(false);
      clearSilenceTimeout();
      submitAfterSilenceRef.current = false;
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setStatus("idle");
    setTranscript("");
    setLanguage(LANGUAGES.find((item) => item.code === event.target.value));
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    setStatus("idle");
    if (listeningRef.current) startListening(true);
  }

  const statusLabels = {
    idle: "Ready when you are",
    listening: "Listening",
    thinking: "Thinking",
    speaking: "Speaking",
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Nova home">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <span>nova</span>
        </a>
        <label className="language-picker">
          <span className="sr-only">Assistant language</span>
          <span className="globe-icon" aria-hidden="true">◎</span>
          <select value={language.code} onChange={changeLanguage}>
            {LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
          <span className="chevron" aria-hidden="true">⌄</span>
        </label>
      </header>

      <section className="assistant-panel" aria-live="polite">
        <div className={`orb-wrap orb-${status}`} aria-hidden="true">
          <div className="orb-glow" />
          <div className="orb">
            <div className="orb-core">
              <span className="orb-wave wave-one" />
              <span className="orb-wave wave-two" />
              <span className="orb-wave wave-three" />
            </div>
          </div>
        </div>

        <div className="status-block">
          <p className="eyebrow">YOUR PERSONAL VOICE ASSISTANT</p>
          <h1>{statusLabels[status]}</h1>
          <p className="helper-text">
            {status === "idle"
              ? "Tap once to start listening. Pause to send your words."
              : status === "listening"
                ? "Speak naturally. I'll send after a short pause."
                : status === "thinking"
                  ? "Putting a thought together…"
                  : "One moment, I'm speaking."}
          </p>
        </div>

        {transcript && (
          <p className="live-transcript">
            <span className="transcript-dot" />
            {transcript}
          </p>
        )}

        <button
          className={`mic-button mic-${status}`}
          type="button"
          onClick={toggleListening}
          aria-label={autoListen ? "Stop listening" : "Start listening"}
          aria-pressed={autoListen}
          disabled={status === "thinking"}
        >
          <span className="mic-button-inner">
            {autoListen ? <StopIcon /> : <MicIcon />}
          </span>
        </button>
        <span className="mic-hint">
          {autoListen
            ? status === "listening"
              ? "PAUSE TO SEND"
              : "TAP MIC TO STOP"
            : "TAP MIC TO START"}
        </span>

        {status === "speaking" && (
          <button className="stop-speaking" type="button" onClick={stopSpeaking}>
            <span className="stop-square" />
            Stop speaking
          </button>
        )}

        {error && (
          <div className="error-message" role="alert">
            <span aria-hidden="true">!</span>
            {error}
          </div>
        )}
      </section>

      <section className="conversation" aria-label="Conversation">
        <div className="conversation-heading">
          <span>CONVERSATION</span>
          <span className="conversation-count">
            {messages.length ? `${messages.length} messages` : "NEW"}
          </span>
        </div>
        <div className="messages" ref={conversationRef}>
          {messages.length === 0 ? (
            <div className="empty-state">
              <span className="sparkle" aria-hidden="true">✦</span>
              <p>Your conversation will appear here.</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <article
                className={`message message-${message.role}`}
                key={`${index}-${message.role}`}
              >
                {message.role === "assistant" && (
                  <span className="message-avatar" aria-hidden="true">
                    <span />
                  </span>
                )}
                <p>{message.content}</p>
              </article>
            ))
          )}
        </div>
      </section>

      <footer className="footer">
        <span className="powered-dot" />
        <span>POWERED BY GEMINI</span>
        <span className="footer-divider">·</span>
        <span>VOICE BY YOUR BROWSER</span>
      </footer>
    </main>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2" />
    </svg>
  );
}

export default App;
