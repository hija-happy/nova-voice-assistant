import { DEFAULT_PERSONALITY, isPersonality } from "./personality.js";
import {
  DEFAULT_RESPONSE_LENGTH,
  isResponseLength,
} from "./responseLength.js";

export const CONVERSATIONS_STORAGE_KEY = "nova-conversations-v1";
export const MESSAGE_HISTORY_KEY = "nova-chat-messages-v1";

const EMPTY_CONVERSATION_DATA = {
  conversations: [],
  activeConversationId: null,
};

function isMessage(message) {
  if (
    message !== null &&
    typeof message === "object" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string"
  ) {
    if (message.sources === undefined) return true;
    return (
      Array.isArray(message.sources) &&
      message.sources.every(
        (source, index) =>
          source !== null &&
          typeof source === "object" &&
          source.number === index + 1 &&
          typeof source.title === "string" &&
          typeof source.url === "string" &&
          isHttpUrl(source.url)
      )
    );
  }
  return false;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function isConversation(conversation) {
  return (
    conversation !== null &&
    typeof conversation === "object" &&
    typeof conversation.id === "string" &&
    conversation.id.length > 0 &&
    typeof conversation.title === "string" &&
    typeof conversation.createdAt === "string" &&
    typeof conversation.updatedAt === "string" &&
    (conversation.personality === undefined ||
      isPersonality(conversation.personality)) &&
    (conversation.responseLength === undefined ||
      isResponseLength(conversation.responseLength)) &&
    Array.isArray(conversation.messages) &&
    conversation.messages.every(isMessage)
  );
}

function isConversationData(data) {
  if (
    data === null ||
    typeof data !== "object" ||
    !Array.isArray(data.conversations) ||
    !data.conversations.every(isConversation)
  ) {
    return false;
  }

  const ids = new Set(data.conversations.map((conversation) => conversation.id));
  return (
    ids.size === data.conversations.length &&
    (data.activeConversationId === null || ids.has(data.activeConversationId))
  );
}

function createConversationId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function getConversationTitle(message) {
  const title = message.replace(/\s+/g, " ").trim();
  if (!title) return "New conversation";
  return title.length > 48 ? `${title.slice(0, 47).trimEnd()}…` : title;
}

export function createConversation(
  messages = [],
  title = "New conversation",
  personality = DEFAULT_PERSONALITY,
  responseLength = DEFAULT_RESPONSE_LENGTH
) {
  const now = new Date().toISOString();
  return {
    id: createConversationId(),
    title,
    personality,
    responseLength,
    messages,
    createdAt: now,
    updatedAt: now,
  };
}

export function loadConversationData(storage) {
  const savedConversations = storage.getItem(CONVERSATIONS_STORAGE_KEY);
  if (savedConversations !== null) {
    const data = JSON.parse(savedConversations);
    if (!isConversationData(data)) {
      throw new Error("Saved conversation history has an invalid format.");
    }
    const needsSave = data.conversations.some(
      (conversation) =>
        conversation.personality === undefined ||
        conversation.responseLength === undefined
    );
    return {
      data: needsSave
        ? {
            ...data,
            conversations: data.conversations.map((conversation) => ({
              ...conversation,
              personality: conversation.personality || DEFAULT_PERSONALITY,
              responseLength:
                conversation.responseLength || DEFAULT_RESPONSE_LENGTH,
            })),
          }
        : data,
      needsSave,
    };
  }

  const savedMessages = storage.getItem(MESSAGE_HISTORY_KEY);
  if (savedMessages === null) {
    return { data: EMPTY_CONVERSATION_DATA, needsSave: false };
  }

  const messages = JSON.parse(savedMessages);
  if (!Array.isArray(messages) || !messages.every(isMessage)) {
    throw new Error("Saved message history has an invalid format.");
  }
  if (messages.length === 0) {
    return { data: EMPTY_CONVERSATION_DATA, needsSave: false };
  }

  const firstUserMessage = messages.find((message) => message.role === "user");
  const conversation = createConversation(
    messages,
    firstUserMessage ? getConversationTitle(firstUserMessage.content) : "New conversation"
  );
  return {
    data: {
      conversations: [conversation],
      activeConversationId: conversation.id,
    },
    needsSave: true,
  };
}

export function saveConversationData(storage, data) {
  if (!isConversationData(data)) {
    throw new TypeError("Only valid conversation history can be saved.");
  }

  storage.setItem(
    CONVERSATIONS_STORAGE_KEY,
    JSON.stringify({
      conversations: data.conversations,
      activeConversationId: data.activeConversationId,
    })
  );
  storage.removeItem(MESSAGE_HISTORY_KEY);
}

export function filterConversations(conversations, query) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return conversations;

  return conversations.filter(
    (conversation) =>
      conversation.title.toLowerCase().includes(normalizedQuery) ||
      conversation.messages.some((message) =>
        message.content.toLowerCase().includes(normalizedQuery)
      )
  );
}

export function serializeConversation(conversation, format) {
  if (format === "json") return JSON.stringify(conversation, null, 2);
  if (format === "txt") {
    const transcript = conversation.messages
      .map((message) => `${message.role === "user" ? "You" : "Nova"}: ${message.content}`)
      .join("\n\n");
    return `${conversation.title}\n\n${transcript}`;
  }
  throw new TypeError(`Unsupported conversation export format: ${format}`);
}
