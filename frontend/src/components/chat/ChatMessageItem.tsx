import { type ReactNode } from 'react';
import type { ChatMessage, RagSource } from '../../types/chat.ts';

interface ChatMessageItemProps {
  message: ChatMessage;
  isActiveSources: boolean;
  selectedSourceId: number | null;
  onSelectCitation: (messageId: string, sourceId: number) => void;
  onInspectSources: (messageId: string) => void;
}

const CITATION_SPLIT_REGEX = /(\[\d+\])/g;
const CITATION_NUMBER_REGEX = /^\[(\d+)\]$/;

function renderCitedContent(
  content: string,
  sources: RagSource[],
  messageId: string,
  isActiveSources: boolean,
  selectedSourceId: number | null,
  onSelectCitation: (messageId: string, sourceId: number) => void,
): ReactNode[] {
  const sourceById = new Map<number, RagSource>();
  for (const source of sources) {
    sourceById.set(source.sourceId, source);
  }

  return content.split(CITATION_SPLIT_REGEX).map((part, index) => {
    const match = CITATION_NUMBER_REGEX.exec(part);
    if (!match) {
      return <span key={`text-${index}`}>{part}</span>;
    }

    const sourceId = Number(match[1]);
    const matchedSource = sourceById.get(sourceId);
    if (!matchedSource) {
      // Leave unmatched citation markers as ordinary text without inventing references.
      return <span key={`unmatched-${index}`}>{part}</span>;
    }

    const isSelected = isActiveSources && selectedSourceId === sourceId;

    return (
      <button
        key={`citation-${index}-${sourceId}`}
        type="button"
        onClick={() => onSelectCitation(messageId, sourceId)}
        aria-label={`View source ${sourceId}: ${matchedSource.filename}`}
        aria-pressed={isSelected}
        className={`mx-0.5 inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-400 ${
          isSelected
            ? 'bg-sky-400 text-slate-950'
            : 'bg-sky-400/15 text-sky-300 hover:bg-sky-400/25'
        }`}
      >
        {part}
      </button>
    );
  });
}

export function ChatMessageItem({
  message,
  isActiveSources,
  selectedSourceId,
  onSelectCitation,
  onInspectSources,
}: ChatMessageItemProps) {
  if (message.role === 'user') {
    return (
      <article aria-label="Your question" className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-sky-400/30 bg-sky-400/10 px-4 py-3 text-sm leading-relaxed text-slate-100">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-sky-300">
            You
          </p>
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </article>
    );
  }

  const sources = message.sources ?? [];

  return (
    <article aria-label="DevDocs AI answer" className="flex justify-start">
      <div
        className={`max-w-[92%] space-y-3 rounded-2xl rounded-bl-sm border px-4 py-3.5 text-sm leading-relaxed text-slate-100 transition ${
          isActiveSources ? 'border-slate-600 bg-slate-800/90' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            DevDocs AI
          </span>
          {sources.length > 0 && (
            <button
              type="button"
              onClick={() => onInspectSources(message.id)}
              className={`rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                isActiveSources
                  ? 'border-sky-400/50 bg-sky-400/10 text-sky-300'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {sources.length} {sources.length === 1 ? 'source' : 'sources'}
            </button>
          )}
        </div>

        <div className="whitespace-pre-wrap break-words text-slate-200">
          {renderCitedContent(
            message.content,
            sources,
            message.id,
            isActiveSources,
            selectedSourceId,
            onSelectCitation,
          )}
        </div>

        {message.hasSufficientContext === false && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            No matching document chunks were retrieved for this question. Try uploading relevant
            files or rephrasing your query.
          </p>
        )}
      </div>
    </article>
  );
}
