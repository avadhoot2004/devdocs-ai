import type { SimilarChunk } from '../../types/search.ts';

interface SearchResultCardProps {
  chunk: SimilarChunk;
  rank: number;
}

export function SearchResultCard({ chunk, rank }: SearchResultCardProps) {
  return (
    <article
      aria-label={`Search result ${rank}: ${chunk.filename}`}
      className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-800/50 px-4 py-2.5 text-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
            #{rank}
          </span>
          <span className="truncate font-mono font-medium text-white" title={chunk.filename}>
            {chunk.filename}
          </span>
          <span className="font-mono text-sky-400">
            Lines {chunk.startLine}&ndash;{chunk.endLine}
          </span>
          <span className="text-slate-400">Chunk {chunk.chunkIndex}</span>
        </div>

        <div className="flex shrink-0 items-center gap-3 font-mono text-[11px]">
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
            Similarity: {chunk.similarity.toFixed(4)}
          </span>
          <span className="text-slate-400">Distance: {chunk.distance.toFixed(4)}</span>
        </div>
      </header>

      <pre className="max-h-72 overflow-auto whitespace-pre p-4 font-mono text-xs leading-relaxed text-slate-200">
        {chunk.content}
      </pre>
    </article>
  );
}
