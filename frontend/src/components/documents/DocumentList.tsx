import type { UploadedDocument } from '../../types/documents.ts';

interface DocumentListProps {
  documents: UploadedDocument[];
  activeDocumentId: string | null;
  onInspect: (doc: UploadedDocument) => void;
}

export function DocumentList({ documents, activeDocumentId, onInspect }: DocumentListProps) {
  if (documents.length === 0) {
    return (
      <section
        aria-label="Uploaded documents"
        className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center"
      >
        <p className="text-sm font-medium text-slate-300">No documents uploaded in this session</p>
        <p className="mt-1 text-xs text-slate-400">
          Upload `.ts`, `.js`, `.md`, or `.txt` files above to index them into ChromaDB.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Uploaded documents" className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-200">
        Uploaded This Session ({documents.length})
      </h3>

      <ul className="space-y-2.5">
        {documents.map((doc) => {
          const isActive = activeDocumentId === doc.documentId;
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
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-sky-400">
                    {doc.extension}
                  </span>
                  <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-400">
                    {doc.storageStatus}
                  </span>
                </div>

                <p className="text-xs text-slate-400">
                  {doc.totalCharacters.toLocaleString()} chars &middot; {doc.chunkCount}{' '}
                  {doc.chunkCount === 1 ? 'chunk' : 'chunks'}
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
