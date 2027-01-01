import type { ChunkInspectionState } from '../../hooks/useDocuments.ts';

interface ChunkViewerProps {
  state: ChunkInspectionState;
  onClose: () => void;
}

export function ChunkViewer({ state, onClose }: ChunkViewerProps) {
  if (!state.documentId) {
    return null;
  }

  return (
    <section
      aria-label={`Stored chunks for ${state.filename ?? state.documentId}`}
      className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-5"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">
            Chunks: {state.filename ?? state.documentId}
          </h3>
          {!state.isLoading && !state.error && (
            <p className="mt-0.5 text-xs text-slate-400">
              {state.chunks.length} stored {state.chunks.length === 1 ? 'chunk' : 'chunks'} retrieved
              from ChromaDB
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close chunk viewer"
          className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
        >
          Close
        </button>
      </div>

      {state.isLoading && (
        <p role="status" className="text-sm text-slate-300">
          Loading stored chunks...
        </p>
      )}

      {state.error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {state.error}
        </p>
      )}

      {!state.isLoading && !state.error && state.chunks.length === 0 && (
        <p className="text-sm text-slate-400">No stored chunks found for this document.</p>
      )}

      {!state.isLoading && !state.error && state.chunks.length > 0 && (
        <ul className="space-y-3">
          {state.chunks.map((chunk) => (
            <li
              key={chunk.chunkId}
              className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-800/50 px-3.5 py-2 text-xs">
                <span className="font-medium text-slate-200">
                  Chunk #{chunk.chunkIndex} &middot; {chunk.filename}
                </span>
                <span className="font-mono text-sky-400">
                  Lines {chunk.startLine}&ndash;{chunk.endLine}
                </span>
              </div>
              <pre className="overflow-x-auto whitespace-pre p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                {chunk.content}
              </pre>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
