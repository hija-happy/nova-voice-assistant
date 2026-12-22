/**
 * Sidebar panel for searching, creating, selecting, renaming, and deleting conversations.
 */
export default function HistoryPanel({
  conversationsCount,
  visibleConversations,
  activeConversationId,
  searchQuery,
  onSearchQueryChange,
  renamingId,
  renameDraft,
  onRenameDraftChange,
  onStartNewConversation,
  onClearAllHistory,
  onSelectConversation,
  onBeginRename,
  onSaveRename,
  onCancelRename,
  onDeleteConversation,
}) {
  return (
    <section className="history-panel" aria-label="Conversation history">
      <div className="history-heading">
        <div>
          <p className="eyebrow">YOUR HISTORY</p>
          <h2>Conversations</h2>
        </div>
        <div className="history-actions">
          <button type="button" onClick={onStartNewConversation}>
            New
          </button>
          <button
            type="button"
            onClick={onClearAllHistory}
            disabled={conversationsCount === 0}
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
          onChange={(event) => onSearchQueryChange(event.target.value)}
        />
      </label>
      {visibleConversations.length === 0 ? (
        <p className="history-empty">
          {conversationsCount
            ? "No conversations match your search."
            : "Your saved conversations will appear here."}
        </p>
      ) : (
        <ul className="conversation-list">
          {visibleConversations.map((conversation) => (
            <li
              className={`history-item ${
                conversation.id === activeConversationId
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
                    onSaveRename(conversation.id);
                  }}
                >
                  <input
                    aria-label="Conversation title"
                    value={renameDraft}
                    onChange={(event) => onRenameDraftChange(event.target.value)}
                    autoFocus
                  />
                  <button type="submit" disabled={!renameDraft.trim()}>
                    Save
                  </button>
                  <button type="button" onClick={onCancelRename}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="history-conversation"
                    aria-pressed={conversation.id === activeConversationId}
                    onClick={() => onSelectConversation(conversation)}
                  >
                    <span className="history-title">{conversation.title}</span>
                    <span className="history-meta">
                      {conversation.messages.length} messages
                    </span>
                  </button>
                  <div className="history-item-actions">
                    <button
                      type="button"
                      onClick={() => onBeginRename(conversation)}
                      aria-label={`Rename ${conversation.title}`}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conversation)}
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
  );
}
