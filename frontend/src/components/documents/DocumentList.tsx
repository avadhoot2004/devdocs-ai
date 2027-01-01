import type { DocumentSummary } from '../../types/documents.ts';

interface DocumentListProps {
  documents: DocumentSummary[];
  activeDocumentId: string | null;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onInspect: (doc: DocumentSummary) => void;
}

function getFileExtension(filename: string): string | null {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) {
    return null;
  }
  return filename.slice(lastDot).toLowerCase();
}

export function DocumentList({
  documents,
  activeDocumentId,
  isLoading = false,
  error = null,
  onRetry,
  onInspect,
}: DocumentListProps) {
  if (isLoading && documents.length === 0) {
    return (
      <section
        aria-label="Indexed documents"
        className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center"
      >
        <p role="status" aria-live="polite" className="text-sm text-slate-300">
          Loading indexed documents...
        </p>
      </section>
    );
  }

  if (error && documents.length === 0) {
    return (
      <section
        aria-label="Indexed documents"
        className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center"
      >
        <p role="alert" className="text-sm text-rose-200">
          {error}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
          >
            Retry
          </button>
        )}
      </section>
    );
  }

  if (documents.length === 0) {
    return (
      <section
        aria-label="Indexed documents"
        className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center"
      >
        <p className="text-sm font-medium text-slate-300">No documents indexed yet</p>
        <p className="mt-1 text-xs text-slate-400">
          Upload `.ts`, `.js`, `.md`, or `.txt` files above to index them into ChromaDB.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Indexed documents" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-200">
          Indexed Documents ({documents.length})
        </h3>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      <ul className="space-y-2.5">
        {documents.map((doc) => {
          const isActive = activeDocumentId === doc.documentId;
          const extension = getFileExtension(doc.filename);

          return (
            <li
              key={doc.documentId}
              className={`flex flex-col gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center sm:justify-between ${
                isActive
                  ? 'border-sky-400/60 bg-slate-800'
                  : 'border-slate-800 bg-slate-900 hover:border-slate-700'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="max-w-full truncate text-sm font-medium text-white"
                    title={doc.filename}
                  >
                    {doc.filename}
                  </span>
                  {extension && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-sky-400">
                      {extension}
                    </span>
                  )}
                  <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-400">
                    stored
                  </span>
                </div>

                <p className="text-xs text-slate-400">
                  {doc.chunkCount} {doc.chunkCount === 1 ? 'chunk' : 'chunks'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onInspect(doc)}
                className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
              >
                {isActive ? 'Viewing Chunks' : 'Inspect Chunks'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
