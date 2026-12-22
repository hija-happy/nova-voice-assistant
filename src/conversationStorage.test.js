import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONVERSATIONS_STORAGE_KEY,
  createConversation,
  filterConversations,
  getConversationTitle,
  loadConversationData,
  MESSAGE_HISTORY_KEY,
  saveConversationData,
  serializeConversation,
} from "./conversationStorage.js";

function createStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

test("loads an empty history when browser storage has no saved conversation", () => {
  assert.deepEqual(loadConversationData(createStorage()), {
    data: { conversations: [], activeConversationId: null },
    needsSave: false,
  });
});

test("migrates the previous single-conversation storage format", () => {
  const messages = [
    { role: "user", content: "Remember my project" },
    { role: "assistant", content: "I will." },
  ];
  const { data, needsSave } = loadConversationData(
    createStorage({ [MESSAGE_HISTORY_KEY]: JSON.stringify(messages) })
  );

  assert.equal(needsSave, true);
  assert.equal(data.conversations.length, 1);
  assert.equal(data.activeConversationId, data.conversations[0].id);
  assert.equal(data.conversations[0].title, "Remember my project");
  assert.equal(data.conversations[0].personality, "general");
  assert.deepEqual(data.conversations[0].messages, messages);
  const storage = createStorage({ [MESSAGE_HISTORY_KEY]: JSON.stringify(messages) });
  saveConversationData(storage, data);
  assert.equal(storage.getItem(MESSAGE_HISTORY_KEY), null);
  assert.ok(storage.getItem(CONVERSATIONS_STORAGE_KEY));
});

test("round-trips multiple conversations and the selected conversation", () => {
  const storage = createStorage();
  const first = createConversation([{ role: "user", content: "First" }], "First");
  const second = createConversation([{ role: "assistant", content: "Second" }], "Second");
  const data = {
    conversations: [first, second],
    activeConversationId: second.id,
  };

  saveConversationData(storage, data);

  assert.deepEqual(loadConversationData(storage), { data, needsSave: false });
  assert.ok(storage.getItem(CONVERSATIONS_STORAGE_KEY));
});

test("rejects malformed or invalid saved conversation data", () => {
  assert.throws(
    () => loadConversationData(createStorage({ [CONVERSATIONS_STORAGE_KEY]: "{" })),
    SyntaxError
  );
  assert.throws(
    () =>
      loadConversationData(
        createStorage({
          [CONVERSATIONS_STORAGE_KEY]: JSON.stringify({
            conversations: [{ id: "bad", messages: [] }],
            activeConversationId: "bad",
          }),
        })
      ),
    /invalid format/
  );
});

test("searches conversation titles and message content case-insensitively", () => {
  const conversations = [
    createConversation([{ role: "user", content: "How do I build a garden?" }], "Garden"),
    createConversation([{ role: "user", content: "Hello" }], "Greetings"),
  ];

  assert.deepEqual(filterConversations(conversations, "GARDEN"), [conversations[0]]);
  assert.deepEqual(filterConversations(conversations, "build a"), [conversations[0]]);
  assert.deepEqual(filterConversations(conversations, ""), conversations);
});

test("generates concise titles and exports a conversation as text or JSON", () => {
  const conversation = createConversation(
    [
      { role: "user", content: "Hi Nova" },
      { role: "assistant", content: "Hello there" },
    ],
    "Hi Nova"
  );

  assert.equal(getConversationTitle(`  ${"A".repeat(55)}   question `).length, 48);
  assert.match(serializeConversation(conversation, "txt"), /You: Hi Nova\n\nNova: Hello there/);
  assert.deepEqual(
    JSON.parse(serializeConversation(conversation, "json")),
    conversation
  );
});

test("persists web citations and rejects unsafe citation URLs", () => {
  const conversation = createConversation(
    [
      {
        role: "assistant",
        content: "Current answer [1].",
        sources: [
          { number: 1, title: "Current source", url: "https://example.com/news" },
        ],
      },
    ],
    "Current events"
  );
  const storage = createStorage();
  const data = {
    conversations: [conversation],
    activeConversationId: conversation.id,
  };

  saveConversationData(storage, data);
  assert.deepEqual(loadConversationData(storage), { data, needsSave: false });

  const unsafeConversation = createConversation(
    [
      {
        role: "assistant",
        content: "Unsafe citation.",
        sources: [{ number: 1, title: "Bad", url: "javascript:alert(1)" }],
      },
    ],
    "Unsafe"
  );
  assert.throws(
    () =>
      saveConversationData(storage, {
        conversations: [unsafeConversation],
        activeConversationId: unsafeConversation.id,
      }),
    /Only valid conversation history/
  );
});

test("persists each conversation personality and migrates older records", () => {
  const codingConversation = createConversation(
    [{ role: "user", content: "Review this function" }],
    "Coding",
    "coding",
    "detailed"
  );
  const storage = createStorage();
  const codingData = {
    conversations: [codingConversation],
    activeConversationId: codingConversation.id,
  };
  saveConversationData(storage, codingData);
  assert.deepEqual(loadConversationData(storage), {
    data: codingData,
    needsSave: false,
  });

  const legacyConversation = { ...codingConversation };
  delete legacyConversation.personality;
  delete legacyConversation.responseLength;
  storage.setItem(
    CONVERSATIONS_STORAGE_KEY,
    JSON.stringify({
      conversations: [legacyConversation],
      activeConversationId: legacyConversation.id,
    })
  );
  const migrated = loadConversationData(storage);
  assert.equal(migrated.needsSave, true);
  assert.equal(migrated.data.conversations[0].personality, "general");
  assert.equal(migrated.data.conversations[0].responseLength, "balanced");
});

test("rejects conversations with an unsupported personality", () => {
  const conversation = createConversation([], "Unsupported", "villain");
  assert.throws(
    () =>
      saveConversationData(createStorage(), {
        conversations: [conversation],
        activeConversationId: conversation.id,
      }),
    /Only valid conversation history/
  );
});

test("rejects conversations with an unsupported response length", () => {
  const conversation = createConversation([], "Unsupported", "general", "very-long");
  assert.throws(
    () =>
      saveConversationData(createStorage(), {
        conversations: [conversation],
        activeConversationId: conversation.id,
      }),
    /Only valid conversation history/
  );
});
