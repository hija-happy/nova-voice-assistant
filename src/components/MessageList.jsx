/**
 * Conversation message list with live web sources and Copy/Replay/Regenerate actions.
 */
export default function MessageList({
  messages,
  activeConversation,
  activeConversationId,
  streamConversationId,
  isGenerating,
  copiedMessageIndex,
  onCopyMessage,
  onReplayMessage,
  onRegenerateLastResponse,
  containerRef,
}) {
  return (
    <div className="messages" ref={containerRef}>
      {messages.length === 0 ? (
        <div className="empty-state">
          <span className="sparkle" aria-hidden="true">
            ✦
          </span>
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
                  activeConversationId === streamConversationId &&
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
                        <a href={source.url} target="_blank" rel="noreferrer">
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
                    onClick={() => onCopyMessage(message.content, index)}
                    aria-label={`Copy ${message.role} message`}
                  >
                    {copiedMessageIndex === index ? "Copied" : "Copy"}
                  </button>
                  {message.role === "assistant" && (
                    <>
                      <button
                        type="button"
                        onClick={() => onReplayMessage(message.content)}
                        disabled={isGenerating}
                        aria-label="Replay assistant message"
                      >
                        Replay
                      </button>
                      {index === messages.length - 1 && (
                        <button
                          type="button"
                          onClick={onRegenerateLastResponse}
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
  );
}
