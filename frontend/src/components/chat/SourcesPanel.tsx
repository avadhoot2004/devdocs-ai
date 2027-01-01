import type { RagSource } from '../../types/chat.ts';

interface SourcesPanelProps {
  sources: RagSource[];
  hasSelectedMessage: boolean;
  selectedSourceId: number | null;
  onSelectSource: (sourceId: number) => void;
}

export function SourcesPanel({
  sources,
  hasSelectedMessage,
  selectedSourceId,
  onSelectSource,
}: SourcesPanelProps) {
  return (
    <aside
      aria-label="Source references"
      className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
    >
      <div className="border-b border-slate-800 pb-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          Sources {sources.length > 0 ? `(${sources.length})` : ''}
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Reference metadata returned by the backend for the selected answer.
        </p>
      </div>

      {!hasSelectedMessage && (
        <p className="text-xs text-slate-400">
          Ask a question or click a citation marker to inspect source references.
        </p>
      )}

      {hasSelectedMessage && sources.length === 0 && (
        <p className="text-xs text-slate-400">No source references were returned for this answer.</p>
      )}

      {sources.length > 0 && (
        <ul className="space-y-2">
          {sources.map((source) => {
            const isSelected = selectedSourceId === source.sourceId;
            return (
              <li key={`${source.sourceId}-${source.filename}-${source.chunkIndex}`}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectSource(source.sourceId)}
                  className={`w-full space-y-1 rounded-lg border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    isSelected
                      ? 'border-sky-400 bg-sky-400/10'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-sky-400">
                      Source {source.sourceId}
                    </span>
                    <span className="text-[11px] text-slate-400">Chunk {source.chunkIndex}</span>
                  </div>
                  <p className="truncate font-mono text-xs text-slate-100" title={source.filename}>
                    {source.filename}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Lines {source.startLine}&ndash;{source.endLine}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
