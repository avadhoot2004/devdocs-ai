import { ChatInput } from '../components/chat/ChatInput.tsx';
import { ChatMessageItem } from '../components/chat/ChatMessageItem.tsx';
import { SourcesPanel } from '../components/chat/SourcesPanel.tsx';
import { useChat } from '../hooks/useChat.ts';

export function ChatPage() {
  const {
    messages,
    isLoading,
    error,
    selectedMessageId,
    selectedSourceId,
    activeMessage,
    activeSources,
    sendQuestion,
    selectCitation,
    selectMessageSources,
    selectSource,
  } = useChat();

  return (
    <section className="space-y-6" aria-labelledby="chat-heading">
      <header className="space-y-1.5 border-b border-slate-800 pb-4">
        <h2 id="chat-heading" className="text-2xl font-semibold tracking-tight text-white">
          Chat
        </h2>
        <p className="text-sm text-slate-400">
          Ask questions about your codebase and documentation.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="min-h-[320px] space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            {messages.length === 0 && !isLoading && (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-slate-200">Start a grounded Q&amp;A</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  Ask a question about files indexed in ChromaDB. Answers include numbered citations
                  linked to exact source filenames and line ranges.
                </p>
              </div>
            )}

            {messages.map((message) => (
              <ChatMessageItem
                key={message.id}
                message={message}
                isActiveSources={message.id === selectedMessageId}
                selectedSourceId={selectedSourceId}
                onSelectCitation={selectCitation}
                onInspectSources={selectMessageSources}
              />
            ))}

            {isLoading && (
              <div role="status" aria-live="polite" className="flex justify-start">
                <p className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs text-slate-300">
                  Searching documents and generating answer...
                </p>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {error}
            </p>
          )}

          <ChatInput isLoading={isLoading} onSubmit={sendQuestion} />
        </div>

        <div className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <SourcesPanel
            sources={activeSources}
            hasSelectedMessage={activeMessage !== null}
            selectedSourceId={selectedSourceId}
            onSelectSource={selectSource}
          />
        </div>
      </div>
    </section>
  );
}
