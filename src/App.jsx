import { useEffect, useRef, useState } from "react";
import {
  createConversation,
  filterConversations,
  getConversationTitle,
  loadConversationData,
  saveConversationData,
  serializeConversation,
} from "./conversationStorage.js";
import {
  consumeChatStream,
  extractCompleteSentences,
} from "./chatStream.js";
import {
  DEFAULT_VOICE_PREFERENCES,
  loadVoicePreferences,
  saveVoicePreferences,
} from "./voicePreferences.js";
import {
  DEFAULT_PERSONALITY,
  PERSONALITIES,
  isPersonality,
} from "./personality.js";
import {
  DEFAULT_RESPONSE_LENGTH,
  RESPONSE_LENGTHS,
  isResponseLength,
} from "./responseLength.js";
import {
  ERROR_MESSAGES,
  getChatRequestErrorMessage,
  getSpeechRecognitionErrorMessage,
} from "./errorMessages.js";

const LANGUAGES = [
  { code: "en-US", label: "English" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "hi-IN", label: "Hindi" },
];
const EMPTY_MESSAGES = [];

function getSpeechRecognition() {
  return window.SpeechRecognition || window.webkitSpeechRecognition;
}

function voiceSupportsLanguage(voice, languageCode) {
  const voiceLanguage = voice.lang?.replace("_", "-").toLowerCase();
  const languagePrefix = languageCode.split("-")[0].toLowerCase();
  return (
    voiceLanguage === languagePrefix ||
    voiceLanguage?.startsWith(`${languagePrefix}-`)
  );
}

function App() {
  const [initialVoicePreferences] = useState(() => {
    try {
      return { preferences: loadVoicePreferences(window.localStorage), error: "" };
    } catch (loadError) {
      console.error("Could not load voice preferences:", loadError);
      return {
        preferences: { ...DEFAULT_VOICE_PREFERENCES },
        error: "Saved voice preferences couldn't be loaded; defaults are active.",
      };
    }
  });
  const [voicePreferences, setVoicePreferences] = useState(
    initialVoicePreferences.preferences
  );
  const [voicePreferencesError, setVoicePreferencesError] = useState(
    initialVoicePreferences.error
  );
  const [language, setLanguage] = useState(
    () =>
      LANGUAGES.find(
        (item) => item.code === initialVoicePreferences.preferences.language
      ) || LANGUAGES[0]
  );
  const [status, setStatus] = useState("idle");
  const [isGenerating, setIsGenerating] = useState(false);
  const [autoListen, setAutoListen] = useState(false);
  const [autoDetectLanguage, setAutoDetectLanguage] = useState(
    initialVoicePreferences.preferences.autoDetectLanguage
  );
  const [webSearchEnabled, setWebSearchEnabled] = useState(
    initialVoicePreferences.preferences.webSearchEnabled
  );
  const [transcript, setTranscript] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [availableVoices, setAvailableVoices] = useState([]);
  const [initialHistory] = useState(() => {
    try {
      return { ...loadConversationData(window.localStorage), error: "" };
    } catch (loadError) {
      console.error("Could not load saved conversation history:", loadError);
      return {
        data: { conversations: [], activeConversationId: null },
        needsSave: false,
        error: "Saved conversation history couldn't be loaded from this browser.",
      };
    }
  });
  const [selectedPersonality, setSelectedPersonality] = useState(() => {
    const activeConversation = initialHistory.data.conversations.find(
      (conversation) =>
        conversation.id === initialHistory.data.activeConversationId
    );
    return activeConversation?.personality || DEFAULT_PERSONALITY;
  });
  const [selectedResponseLength, setSelectedResponseLength] = useState(() => {
    const activeConversation = initialHistory.data.conversations.find(
      (conversation) =>
        conversation.id === initialHistory.data.activeConversationId
    );
    return activeConversation?.responseLength || DEFAULT_RESPONSE_LENGTH;
  });
  const [conversationData, setConversationData] = useState(initialHistory.data);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(initialHistory.error);
  const [searchQuery, setSearchQuery] = useState("");
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [copiedMessageIndex, setCopiedMessageIndex] = useState(null);
  const copyFeedbackTimeoutRef = useRef(null);
  const activeConversation = conversationData.conversations.find(
    (conversation) => conversation.id === conversationData.activeConversationId
  );
  const messages = activeConversation?.messages || EMPTY_MESSAGES;
  const recognitionRef = useRef(null);
  const utteranceRef = useRef(null);
  const requestInFlightRef = useRef(false);
  const responseAbortControllerRef = useRef(null);
  const autoDetectLanguageRef = useRef(autoDetectLanguage);
  const webSearchEnabledRef = useRef(webSearchEnabled);
  const selectedPersonalityRef = useRef(selectedPersonality);
  const selectedResponseLengthRef = useRef(selectedResponseLength);
  const responseIdRef = useRef(0);
  const streamConversationIdRef = useRef(null);
  const streamSpeechBufferRef = useRef("");
  const streamSpeechQueueRef = useRef([]);
  const streamSpeechActiveRef = useRef(false);
  const streamFinishedRef = useRef(false);
  const speechWatchdogRef = useRef(null);
  const listeningRef = useRef(false);
  const silenceTimeoutRef = useRef(null);
  const submitAfterSilenceRef = useRef(false);
  const finalTranscriptRef = useRef("");
  const recognitionErrorRef = useRef(false);
  const messagesRef = useRef(messages);
  const conversationRef = useRef(null);
  const initialConversationDataRef = useRef(initialHistory.data);
  const migrationPendingRef = useRef(initialHistory.needsSave);
  const voicePreferencesRef = useRef(voicePreferences);
  const availableVoicesRef = useRef([]);
  const initialVoicePreferencesRef = useRef(initialVoicePreferences.preferences);

  function clearSilenceTimeout() {
    if (silenceTimeoutRef.current !== null) {
      window.clearTimeout(silenceTimeoutRef.current);
      silenceTimeoutRef.current = null;
    }
  }

  function clearSpeechWatchdog() {
    if (speechWatchdogRef.current !== null) {
      window.clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
  }

  function cancelSpeech() {
    clearSpeechWatchdog();
    streamSpeechQueueRef.current = [];
    streamSpeechActiveRef.current = false;
    if (utteranceRef.current) {
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      utteranceRef.current = null;
    }
    window.speechSynthesis?.cancel();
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

  useEffect(() => {
    if (
      conversationData === initialConversationDataRef.current &&
      !migrationPendingRef.current
    ) {
      return;
    }

    try {
      saveConversationData(window.localStorage, conversationData);
      migrationPendingRef.current = false;
      setStorageError("");
    } catch (saveError) {
      console.error("Could not save conversation history:", saveError);
      setStorageError(
        "Conversation history couldn't be saved in this browser and may not survive a refresh."
      );
    }
  }, [conversationData]);

  useEffect(() => {
    if (voicePreferences === initialVoicePreferencesRef.current) return;

    try {
      saveVoicePreferences(window.localStorage, voicePreferences);
      setVoicePreferencesError("");
    } catch (saveError) {
      console.error("Could not save voice preferences:", saveError);
      setVoicePreferencesError(
        "Voice preferences couldn't be saved in this browser."
      );
    }
  }, [voicePreferences]);

  useEffect(() => {
    const synthesis = window.speechSynthesis;
    if (!synthesis || typeof synthesis.getVoices !== "function") return undefined;

    function updateVoices() {
      const voices = synthesis.getVoices();
      availableVoicesRef.current = voices;
      setAvailableVoices(voices);
    }

    updateVoices();
    synthesis.addEventListener("voiceschanged", updateVoices);
    return () => synthesis.removeEventListener("voiceschanged", updateVoices);
  }, []);

  useEffect(
    () => () => {
      listeningRef.current = false;
      clearSilenceTimeout();
      if (copyFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(copyFeedbackTimeoutRef.current);
      }
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      }
      cancelSpeech();
    },
    []
  );

  function appendMessage(message, conversationId) {
    setConversationData((current) => {
      const conversation = current.conversations.find(
        (item) => item.id === conversationId
      );
      if (!conversation) return current;

      const nextMessages = [...conversation.messages, message];
      const title =
        conversation.messages.length === 0 && message.role === "user"
          ? getConversationTitle(message.content)
          : conversation.title;

      return {
        ...current,
        conversations: current.conversations.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                title,
                messages: nextMessages,
                updatedAt: new Date().toISOString(),
              }
            : item
        ),
      };
    });
  }

  function ensureActiveConversation() {
    if (activeConversation) return activeConversation.id;

    const conversation = createConversation(
      [],
      "New conversation",
      selectedPersonalityRef.current,
      selectedResponseLengthRef.current
    );
    messagesRef.current = EMPTY_MESSAGES;
    setConversationData((current) => ({
      conversations: [conversation, ...current.conversations],
      activeConversationId: conversation.id,
    }));
    return conversation.id;
  }

  function updateVoicePreference(name, value) {
    const updatedPreferences = {
      ...voicePreferencesRef.current,
      [name]: value,
    };
    voicePreferencesRef.current = updatedPreferences;
    setVoicePreferences(updatedPreferences);
  }

  function changePersonality(event) {
    const personality = event.target.value;
    if (!isPersonality(personality)) return;

    selectedPersonalityRef.current = personality;
    setSelectedPersonality(personality);
    const conversationId = conversationData.activeConversationId;
    if (!conversationId) return;

    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, personality }
          : conversation
      ),
    }));
  }

  function changeResponseLength(event) {
    const responseLength = event.target.value;
    if (!isResponseLength(responseLength)) return;

    selectedResponseLengthRef.current = responseLength;
    setSelectedResponseLength(responseLength);
    const conversationId = conversationData.activeConversationId;
    if (!conversationId) return;

    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, responseLength }
          : conversation
      ),
    }));
  }

  function finishStreamingSpeech(responseId) {
    if (
      responseId !== responseIdRef.current ||
      !streamFinishedRef.current ||
      streamSpeechActiveRef.current ||
      streamSpeechQueueRef.current.length > 0
    ) {
      return;
    }

    setStatus("idle");
    if (listeningRef.current && voicePreferencesRef.current.autoListenEnabled) {
      startListening(true);
    } else if (listeningRef.current) {
      setListeningMode(false);
    }
  }

  function processSpeechQueue(responseId, speechLanguage) {
    if (responseId !== responseIdRef.current || streamSpeechActiveRef.current) return;

    const sentence = streamSpeechQueueRef.current.shift();
    if (!sentence) {
      finishStreamingSpeech(responseId);
      return;
    }

    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      setError(ERROR_MESSAGES.speech_unsupported);
      processSpeechQueue(responseId, speechLanguage);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(sentence);
    utteranceRef.current = utterance;
    utterance.lang = speechLanguage;
    const preferences = voicePreferencesRef.current;
    const selectedVoice = availableVoicesRef.current.find(
      (voice) =>
        voice.voiceURI === preferences.voiceURI &&
        voiceSupportsLanguage(voice, speechLanguage)
    );
    const matchingVoice =
      selectedVoice ||
      availableVoicesRef.current.find((voice) =>
        voiceSupportsLanguage(voice, speechLanguage)
      );
    if (matchingVoice) utterance.voice = matchingVoice;
    utterance.rate = preferences.rate;
    utterance.pitch = preferences.pitch;
    utterance.volume = preferences.volume;
    streamSpeechActiveRef.current = true;

    const finishUtterance = (event) => {
      if (utteranceRef.current !== utterance) return;
      clearSpeechWatchdog();
      utteranceRef.current = null;
      streamSpeechActiveRef.current = false;
      if (
        event &&
        event.error !== "canceled" &&
        event.error !== "interrupted"
      ) {
        setError(ERROR_MESSAGES.speech_failed);
      }
      processSpeechQueue(responseId, speechLanguage);
    };

    utterance.onstart = () => {
      if (responseId === responseIdRef.current) setStatus("speaking");
    };
    utterance.onend = () => finishUtterance();
    utterance.onerror = (event) => finishUtterance(event);

    clearSpeechWatchdog();
    const watchdogMs = Math.max(
      12000,
      Math.min(
        45000,
        Math.ceil((sentence.length * 160) / Math.max(0.5, preferences.rate)) +
          6000
      )
    );
    speechWatchdogRef.current = window.setTimeout(() => {
      if (utteranceRef.current !== utterance) return;
      window.speechSynthesis?.cancel();
      finishUtterance();
    }, watchdogMs);

    try {
      window.speechSynthesis.speak(utterance);
    } catch (speechError) {
      console.error("Speech synthesis could not start:", speechError);
      finishUtterance({ error: "synthesis-failed" });
    }
  }

  function enqueueSpeechSentence(sentence, responseId, speechLanguage) {
    if (!sentence.trim() || responseId !== responseIdRef.current) return;
    streamSpeechQueueRef.current.push(sentence.trim());
    processSpeechQueue(responseId, speechLanguage);
  }

  function appendAssistantDelta(conversationId, delta) {
    setConversationData((current) => {
      const conversation = current.conversations.find(
        (item) => item.id === conversationId
      );
      if (!conversation) return current;

      const lastMessageIndex = conversation.messages.length - 1;
      const lastMessage = conversation.messages[lastMessageIndex];
      if (!lastMessage || lastMessage.role !== "assistant") return current;

      const messages = [...conversation.messages];
      messages[lastMessageIndex] = {
        ...lastMessage,
        content: `${lastMessage.content}${delta}`,
      };
      return {
        ...current,
        conversations: current.conversations.map((item) =>
          item.id === conversationId
            ? { ...item, messages, updatedAt: new Date().toISOString() }
            : item
        ),
      };
    });
  }

  function setAssistantSources(conversationId, responseId, sources) {
    if (responseId !== responseIdRef.current) return;
    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) => {
        if (conversation.id !== conversationId) return conversation;
        const lastMessageIndex = conversation.messages.length - 1;
        const lastMessage = conversation.messages[lastMessageIndex];
        if (!lastMessage || lastMessage.role !== "assistant") return conversation;
        const messages = [...conversation.messages];
        messages[lastMessageIndex] = { ...lastMessage, sources };
        return { ...conversation, messages };
      }),
    }));
  }

  function removeEmptyAssistantMessage(conversationId) {
    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              messages: conversation.messages.filter(
                (message) => message.role !== "assistant" || message.content
              ),
            }
          : conversation
      ),
    }));
  }

  function handleStreamText(text, conversationId, responseId, speechLanguage) {
    if (responseId !== responseIdRef.current) return;

    appendAssistantDelta(conversationId, text);
    const extracted = extractCompleteSentences(
      `${streamSpeechBufferRef.current}${text}`
    );
    streamSpeechBufferRef.current = extracted.remainder;
    for (const sentence of extracted.sentences) {
      enqueueSpeechSentence(sentence, responseId, speechLanguage);
    }
  }

  async function sendMessage(text) {
    const messageText = text.trim();
    if (!messageText || requestInFlightRef.current) return;
    requestInFlightRef.current = true;
    const responseId = responseIdRef.current + 1;
    responseIdRef.current = responseId;
    const conversationId = ensureActiveConversation();
    let speechLanguage = language.code;
    const userMessage = { role: "user", content: messageText };
    const history = messagesRef.current.slice(-10);
    const controller = new AbortController();
    responseAbortControllerRef.current = controller;
    streamConversationIdRef.current = conversationId;
    streamSpeechBufferRef.current = "";
    streamFinishedRef.current = false;
    cancelSpeech();
    appendMessage(userMessage, conversationId);
    appendMessage({ role: "assistant", content: "" }, conversationId);
    setIsGenerating(true);
    setStatus("thinking");
    setTranscript("");
    setError("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageText,
          history,
          language: speechLanguage,
          autoDetectLanguage: autoDetectLanguageRef.current,
          webSearch: webSearchEnabledRef.current,
          personality: selectedPersonalityRef.current,
          responseLength: selectedResponseLengthRef.current,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          response.status === 429 || result.error === "rate_limit"
            ? "rate_limit"
            : ERROR_MESSAGES[result.error]
              ? result.error
              : "api"
        );
      }
      await consumeChatStream(
        response,
        (delta) =>
          handleStreamText(delta, conversationId, responseId, speechLanguage),
        {
          onSources: (sources) =>
            setAssistantSources(conversationId, responseId, sources),
          onLanguage: (detectedLanguage) => {
            if (LANGUAGES.some((item) => item.code === detectedLanguage)) {
              speechLanguage = detectedLanguage;
            }
          },
          onWarning: (warning) => {
            if (responseId === responseIdRef.current) {
              setError(ERROR_MESSAGES[warning] || ERROR_MESSAGES.search_unavailable);
            }
          },
        }
      );
      if (responseId !== responseIdRef.current) return;

      const finalFragment = streamSpeechBufferRef.current.trim();
      streamSpeechBufferRef.current = "";
      if (finalFragment) {
        enqueueSpeechSentence(finalFragment, responseId, speechLanguage);
      }
      streamFinishedRef.current = true;
      processSpeechQueue(responseId, speechLanguage);
    } catch (requestError) {
      if (controller.signal.aborted || requestError.name === "AbortError") return;
      if (responseId !== responseIdRef.current) return;

      setError(getChatRequestErrorMessage(requestError));
      removeEmptyAssistantMessage(conversationId);
      streamSpeechBufferRef.current = "";
      streamFinishedRef.current = true;
      processSpeechQueue(responseId, speechLanguage);
    } finally {
      if (responseAbortControllerRef.current === controller) {
        responseAbortControllerRef.current = null;
      }
      if (responseId === responseIdRef.current) {
        requestInFlightRef.current = false;
        setIsGenerating(false);
      }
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

    cancelSpeech();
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
          }, voicePreferencesRef.current.silenceDelayMs);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech") return;

        recognitionErrorRef.current = true;
        setListeningMode(false);
        clearSilenceTimeout();
        setError(getSpeechRecognitionErrorMessage(event.error));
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
    if (status === "speaking") cancelSpeech();
    startListening();
  }

  function changeLanguage(event) {
    if (isGenerating || status === "speaking") stopResponse(false);
    if (recognitionRef.current) {
      setListeningMode(false);
      clearSilenceTimeout();
      submitAfterSilenceRef.current = false;
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    cancelSpeech();
    setStatus("idle");
    setTranscript("");
    const nextLanguage =
      LANGUAGES.find((item) => item.code === event.target.value) || LANGUAGES[0];
    setLanguage(nextLanguage);
    updateVoicePreference("language", nextLanguage.code);
  }

  function stopSpeaking() {
    stopResponse();
  }

  function stopResponse(resumeListening = true) {
    responseIdRef.current += 1;
    responseAbortControllerRef.current?.abort();
    requestInFlightRef.current = false;
    streamSpeechBufferRef.current = "";
    streamFinishedRef.current = true;
    streamSpeechQueueRef.current = [];
    streamSpeechActiveRef.current = false;
    if (streamConversationIdRef.current) {
      removeEmptyAssistantMessage(streamConversationIdRef.current);
    }
    cancelSpeech();
    setIsGenerating(false);
    setStatus("idle");
    if (
      resumeListening &&
      listeningRef.current &&
      voicePreferencesRef.current.autoListenEnabled
    ) {
      startListening(true);
    } else if (listeningRef.current) {
      setListeningMode(false);
    }
  }

  function stopVoiceForNavigation() {
    if (isGenerating || status === "speaking") stopResponse(false);
    setListeningMode(false);
    clearSilenceTimeout();
    submitAfterSilenceRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    cancelSpeech();
    setTranscript("");
    setStatus("idle");
  }

  function submitTypedMessage(event) {
    event.preventDefault();
    const text = messageDraft.trim();
    if (!text || requestInFlightRef.current || status === "thinking") return;

    clearSilenceTimeout();
    submitAfterSilenceRef.current = false;
    finalTranscriptRef.current = "";
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.onerror = null;
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    cancelSpeech();
    setTranscript("");
    setMessageDraft("");
    void sendMessage(text);
  }

  function startNewConversation() {
    stopVoiceForNavigation();
    const conversation = createConversation(
      [],
      "New conversation",
      selectedPersonalityRef.current,
      selectedResponseLengthRef.current
    );
    setConversationData((current) => ({
      conversations: [conversation, ...current.conversations],
      activeConversationId: conversation.id,
    }));
    messagesRef.current = EMPTY_MESSAGES;
    setError("");
    setRenamingId(null);
    setMessageDraft("");
  }

  function selectConversation(conversation) {
    stopVoiceForNavigation();
    const personality = conversation.personality || DEFAULT_PERSONALITY;
    selectedPersonalityRef.current = personality;
    setSelectedPersonality(personality);
    const responseLength =
      conversation.responseLength || DEFAULT_RESPONSE_LENGTH;
    selectedResponseLengthRef.current = responseLength;
    setSelectedResponseLength(responseLength);
    setConversationData((current) => ({
      ...current,
      activeConversationId: conversation.id,
    }));
    messagesRef.current = conversation.messages;
    setError("");
    setRenamingId(null);
    setMessageDraft("");
  }

  function beginRename(conversation) {
    setRenamingId(conversation.id);
    setRenameDraft(conversation.title);
  }

  function saveRename(conversationId) {
    const title = renameDraft.trim();
    if (!title) return;

    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, title, updatedAt: new Date().toISOString() }
          : conversation
      ),
    }));
    setRenamingId(null);
  }

  function deleteConversation(conversation) {
    if (
      !window.confirm(`Delete "${conversation.title}"? This cannot be undone.`)
    ) {
      return;
    }

    stopVoiceForNavigation();
    if (conversationData.activeConversationId === conversation.id) {
      const nextConversation = conversationData.conversations.find(
        (item) => item.id !== conversation.id
      );
      const personality =
        nextConversation?.personality || DEFAULT_PERSONALITY;
      selectedPersonalityRef.current = personality;
      setSelectedPersonality(personality);
      const responseLength =
        nextConversation?.responseLength || DEFAULT_RESPONSE_LENGTH;
      selectedResponseLengthRef.current = responseLength;
      setSelectedResponseLength(responseLength);
    }
    setConversationData((current) => {
      const conversations = current.conversations.filter(
        (item) => item.id !== conversation.id
      );
      const activeConversationId =
        current.activeConversationId === conversation.id
          ? conversations[0]?.id || null
          : current.activeConversationId;
      const nextActive = conversations.find(
        (item) => item.id === activeConversationId
      );
      messagesRef.current = nextActive?.messages || EMPTY_MESSAGES;
      return { conversations, activeConversationId };
    });
    setRenamingId(null);
  }

  function clearAllHistory() {
    if (
      !window.confirm(
        "Delete all saved conversations? This cannot be undone."
      )
    ) {
      return;
    }

    stopVoiceForNavigation();
    messagesRef.current = EMPTY_MESSAGES;
    setConversationData({ conversations: [], activeConversationId: null });
    setSearchQuery("");
    setRenamingId(null);
  }

  function exportActiveConversation(format) {
    if (!activeConversation || activeConversation.messages.length === 0) return;

    const contents = serializeConversation(activeConversation, format);
    const blob = new Blob([contents], {
      type: format === "json" ? "application/json" : "text/plain",
    });
    const url = window.URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    const filename =
      activeConversation.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "nova-conversation";
    downloadLink.href = url;
    downloadLink.download = `${filename}.${format}`;
    document.body.append(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  async function copyMessage(content, index) {
    if (!content || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageIndex(index);
      if (copyFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(copyFeedbackTimeoutRef.current);
      }
      copyFeedbackTimeoutRef.current = window.setTimeout(() => {
        setCopiedMessageIndex(null);
        copyFeedbackTimeoutRef.current = null;
      }, 1500);
    } catch (copyError) {
      console.error("Could not copy message:", copyError);
    }
  }

  function replayMessage(content) {
    const text = content.trim();
    if (!text || isGenerating) return;
    cancelSpeech();
    const responseId = responseIdRef.current + 1;
    responseIdRef.current = responseId;
    streamFinishedRef.current = true;
    const { sentences, remainder } = extractCompleteSentences(text);
    for (const sentence of sentences) {
      enqueueSpeechSentence(sentence, responseId, language.code);
    }
    if (remainder.trim()) {
      enqueueSpeechSentence(remainder.trim(), responseId, language.code);
    }
  }

  function regenerateLastResponse() {
    if (!activeConversation || isGenerating || requestInFlightRef.current) return;
    const lastUserIndex = activeConversation.messages.findLastIndex(
      (message) => message.role === "user"
    );
    if (lastUserIndex === -1) return;

    const lastUserContent = activeConversation.messages[lastUserIndex].content;
    const priorMessages = activeConversation.messages.slice(0, lastUserIndex);
    messagesRef.current = priorMessages;
    setConversationData((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) =>
        conversation.id === activeConversation.id
          ? {
              ...conversation,
              messages: priorMessages,
              updatedAt: new Date().toISOString(),
            }
          : conversation
      ),
    }));
    void sendMessage(lastUserContent);
  }

  const statusLabels = {
    idle: "Ready when you are",
    listening: "Listening",
    thinking: "Thinking",
    speaking: "Speaking",
  };
  const visibleConversations = filterConversations(
    [...conversationData.conversations].sort((first, second) =>
      second.updatedAt.localeCompare(first.updatedAt)
    ),
    searchQuery
  );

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
          <span className="sr-only">Speech input and fallback language</span>
          <span className="globe-icon" aria-hidden="true">◎</span>
          <select
            aria-label="Speech input and fallback language"
            value={language.code}
            onChange={changeLanguage}
          >
            {LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
          <span className="chevron" aria-hidden="true">⌄</span>
        </label>
        <details className="voice-settings">
          <summary>Voice controls</summary>
          <div className="voice-settings-panel">
            <label className="settings-field">
              <span>Assistant personality</span>
              <select
                aria-label="Assistant personality"
                value={selectedPersonality}
                onChange={changePersonality}
              >
                {PERSONALITIES.map((personality) => (
                  <option key={personality.id} value={personality.id}>
                    {personality.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-field">
              <span>Response length</span>
              <select
                aria-label="Response length"
                value={selectedResponseLength}
                onChange={changeResponseLength}
              >
                {RESPONSE_LENGTHS.map((preference) => (
                  <option key={preference.id} value={preference.id}>
                    {preference.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-field">
              <span>Browser voice</span>
              <select
                aria-label="Browser voice"
                value={voicePreferences.voiceURI}
                disabled={availableVoices.length === 0}
                onChange={(event) =>
                  updateVoicePreference("voiceURI", event.target.value)
                }
              >
                <option value="">Browser default</option>
                {availableVoices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </label>
            {availableVoices.length === 0 && (
              <p className="settings-note">
                Browser voices are not available yet; the default voice will be used.
              </p>
            )}
            {availableVoices.length > 0 &&
              !availableVoices.some((voice) =>
                voiceSupportsLanguage(voice, language.code)
              ) && (
                <p className="settings-note">
                  No installed {language.label} voice was found; the browser default will be used.
                </p>
              )}
            {voicePreferences.voiceURI &&
              availableVoices.length > 0 &&
              !availableVoices.some(
                (voice) => voice.voiceURI === voicePreferences.voiceURI
              ) && (
                <p className="settings-note">
                  The saved voice is unavailable. The browser default will be used.
                </p>
              )}
            <label className="settings-range">
              <span>
                Speech speed <output>{voicePreferences.rate.toFixed(1)}x</output>
              </span>
              <input
                aria-label="Speech speed"
                type="range"
                min="0.5"
                max="2"
                step="0.1"
                value={voicePreferences.rate}
                onChange={(event) =>
                  updateVoicePreference("rate", Number(event.target.value))
                }
              />
            </label>
            <label className="settings-range">
              <span>
                Pitch <output>{voicePreferences.pitch.toFixed(1)}</output>
              </span>
              <input
                aria-label="Speech pitch"
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={voicePreferences.pitch}
                onChange={(event) =>
                  updateVoicePreference("pitch", Number(event.target.value))
                }
              />
            </label>
            <label className="settings-range">
              <span>
                Volume <output>{Math.round(voicePreferences.volume * 100)}%</output>
              </span>
              <input
                aria-label="Speech volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={voicePreferences.volume}
                onChange={(event) =>
                  updateVoicePreference("volume", Number(event.target.value))
                }
              />
            </label>
            <label className="settings-range">
              <span>
                Pause before sending{" "}
                <output>
                  {(voicePreferences.silenceDelayMs / 1000).toFixed(2)}s
                </output>
              </span>
              <input
                aria-label="Pause before sending"
                type="range"
                min="500"
                max="3000"
                step="250"
                value={voicePreferences.silenceDelayMs}
                onChange={(event) =>
                  updateVoicePreference(
                    "silenceDelayMs",
                    Number(event.target.value)
                  )
                }
              />
            </label>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={voicePreferences.autoListenEnabled}
                onChange={(event) =>
                  updateVoicePreference(
                    "autoListenEnabled",
                    event.target.checked
                  )
                }
              />
              <span>Resume listening after replies</span>
            </label>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={autoDetectLanguage}
                onChange={(event) => {
                  const checked = event.target.checked;
                  autoDetectLanguageRef.current = checked;
                  setAutoDetectLanguage(checked);
                  updateVoicePreference("autoDetectLanguage", checked);
                }}
              />
              <span>Auto-detect reply language</span>
            </label>
            <p className="settings-note">
              Clear Malayalam or Hindi scripts are detected; otherwise NOVA follows the selected language. Turn this off to always use the selected language for replies and speech.
            </p>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={webSearchEnabled}
                onChange={(event) => {
                  const checked = event.target.checked;
                  webSearchEnabledRef.current = checked;
                  setWebSearchEnabled(checked);
                  updateVoicePreference("webSearchEnabled", checked);
                }}
              />
              <span>Use live web search for answers</span>
            </label>
            <p className="settings-note">
              Search uses the optional server-side Tavily key. Search results appear as links.
            </p>
            {voicePreferencesError && (
              <p className="settings-error" role="alert">
                {voicePreferencesError}
              </p>
            )}
          </div>
        </details>
      </header>

      <section className="history-panel" aria-label="Conversation history">
        <div className="history-heading">
          <div>
            <p className="eyebrow">YOUR HISTORY</p>
            <h2>Conversations</h2>
          </div>
          <div className="history-actions">
            <button type="button" onClick={startNewConversation}>
              New
            </button>
            <button
              type="button"
              onClick={clearAllHistory}
              disabled={conversationData.conversations.length === 0}
            >
              Clear all
            </button>
          </div>
        </div>
        <label className="history-search">
          <span className="sr-only">Search conversations and messages</span>
          <input
            type="search"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </label>
        {visibleConversations.length === 0 ? (
          <p className="history-empty">
            {conversationData.conversations.length
              ? "No conversations match your search."
              : "Your saved conversations will appear here."}
          </p>
        ) : (
          <ul className="conversation-list">
            {visibleConversations.map((conversation) => (
              <li
                className={`history-item ${
                  conversation.id === conversationData.activeConversationId
                    ? "history-item-active"
                    : ""
                }`}
                key={conversation.id}
              >
                {renamingId === conversation.id ? (
                  <form
                    className="rename-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      saveRename(conversation.id);
                    }}
                  >
                    <input
                      aria-label="Conversation title"
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      autoFocus
                    />
                    <button type="submit" disabled={!renameDraft.trim()}>
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="history-conversation"
                      aria-pressed={
                        conversation.id === conversationData.activeConversationId
                      }
                      onClick={() => selectConversation(conversation)}
                    >
                      <span className="history-title">{conversation.title}</span>
                      <span className="history-meta">
                        {conversation.messages.length} messages
                      </span>
                    </button>
                    <div className="history-item-actions">
                      <button
                        type="button"
                        onClick={() => beginRename(conversation)}
                        aria-label={`Rename ${conversation.title}`}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteConversation(conversation)}
                        aria-label={`Delete ${conversation.title}`}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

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
          disabled={isGenerating}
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

        {(isGenerating || status === "speaking") && (
          <button className="stop-speaking" type="button" onClick={stopSpeaking}>
            <span className="stop-square" />
            Stop response
          </button>
        )}

        {error && (
          <div className="error-message" role="alert">
            <span aria-hidden="true">!</span>
            {error}
          </div>
        )}
        {storageError && (
          <div className="error-message" role="alert">
            <span aria-hidden="true">!</span>
            {storageError}
          </div>
        )}
      </section>

      <section className="conversation" aria-label="Conversation">
        <div className="conversation-header">
          <div className="conversation-heading">
            <span>CONVERSATION</span>
            <span className="conversation-count">
              {activeConversation
                ? `${messages.length} messages`
                : "NO ACTIVE CHAT"}
            </span>
          </div>
          <div className="conversation-export">
            <button
              type="button"
              onClick={() => exportActiveConversation("txt")}
              disabled={!activeConversation || messages.length === 0}
              aria-label="Export active conversation as TXT"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={() => exportActiveConversation("json")}
              disabled={!activeConversation || messages.length === 0}
              aria-label="Export active conversation as JSON"
            >
              JSON
            </button>
          </div>
        </div>
        <form className="text-composer" onSubmit={submitTypedMessage}>
          <label className="sr-only" htmlFor="message-draft">
            Type a message to Nova
          </label>
          <input
            id="message-draft"
            type="text"
            autoComplete="off"
            placeholder="Type a message..."
            value={messageDraft}
            onChange={(event) => setMessageDraft(event.target.value)}
            disabled={isGenerating}
          />
          <button
            type="submit"
            disabled={!messageDraft.trim() || isGenerating}
            aria-label="Send message"
          >
            Send
          </button>
        </form>
        <div className="messages" ref={conversationRef}>
          {messages.length === 0 ? (
            <div className="empty-state">
              <span className="sparkle" aria-hidden="true">✦</span>
              <p>
                {activeConversation
                  ? "Your conversation will appear here."
                  : "Start a new conversation or tap the mic to begin."}
              </p>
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
                <div className="message-content">
                  <p>
                    {message.content ||
                      (isGenerating &&
                      conversationData.activeConversationId ===
                        streamConversationIdRef.current &&
                      message.role === "assistant"
                        ? "…"
                        : "")}
                  </p>
                  {message.sources?.length > 0 && (
                    <div className="message-sources" aria-label="Live web sources">
                      <span>LIVE SOURCES</span>
                      <ul>
                        {message.sources.map((source) => (
                          <li key={source.number}>
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              [{source.number}] {source.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {message.content && (
                    <div className="message-actions">
                      <button
                        type="button"
                        onClick={() => copyMessage(message.content, index)}
                        aria-label={`Copy ${message.role} message`}
                      >
                        {copiedMessageIndex === index ? "Copied" : "Copy"}
                      </button>
                      {message.role === "assistant" && (
                        <>
                          <button
                            type="button"
                            onClick={() => replayMessage(message.content)}
                            disabled={isGenerating}
                            aria-label="Replay assistant message"
                          >
                            Replay
                          </button>
                          {index === messages.length - 1 && (
                            <button
                              type="button"
                              onClick={regenerateLastResponse}
                              disabled={isGenerating}
                              aria-label="Regenerate assistant response"
                            >
                              Regenerate
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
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
