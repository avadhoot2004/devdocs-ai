import { SearchFilters } from '../components/search/SearchFilters.tsx';
import { SearchInput } from '../components/search/SearchInput.tsx';
import { SearchResultCard } from '../components/search/SearchResultCard.tsx';
import { useSearch } from '../hooks/useSearch.ts';

export function SearchPage() {
  const {
    query,
    setQuery,
    filters,
    setFilters,
    results,
    totalFound,
    lastExecutedQuery,
    isLoading,
    error,
    runSearch,
    clearResults,
  } = useSearch();

  return (
    <section className="space-y-6" aria-labelledby="search-heading">
      <header className="space-y-1.5 border-b border-slate-800 pb-4">
        <h2 id="search-heading" className="text-2xl font-semibold tracking-tight text-white">
          Semantic Search
        </h2>
        <p className="text-sm text-slate-400">
          Find relevant code and documentation using semantic retrieval.
        </p>
      </header>

      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <SearchInput
          value={query}
          isLoading={isLoading}
          onChange={setQuery}
          onSubmit={() => void runSearch()}
        />
        <SearchFilters filters={filters} disabled={isLoading} onChange={setFilters} />
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      {isLoading && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-6 text-center text-sm text-slate-300"
        >
          Searching indexed document chunks...
        </p>
      )}

      {!isLoading && lastExecutedQuery === null && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center">
          <p className="text-sm font-medium text-slate-200">Search your indexed codebase</p>
          <p className="mt-1 text-xs text-slate-400">
            Enter a natural-language query to retrieve matching chunks ranked by cosine similarity.
          </p>
        </div>
      )}

      {!isLoading && lastExecutedQuery !== null && results.length === 0 && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-sm font-medium text-slate-200">No matching chunks found</p>
          <p className="mt-1 text-xs text-slate-400">
            No results matched &ldquo;{lastExecutedQuery}&rdquo;. Try lowering the optional
            minimum similarity filter or uploading more documents.
          </p>
        </div>
      )}

      {!isLoading && results.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Showing <span className="font-semibold text-slate-200">{totalFound}</span>{' '}
              {totalFound === 1 ? 'result' : 'results'} for &ldquo;{lastExecutedQuery}&rdquo;
              (cosine similarity score, not confidence).
            </p>
            <button
              type="button"
              onClick={clearResults}
              className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Clear Results
            </button>
          </div>

          <div className="space-y-3">
            {results.map((chunk, index) => (
              <SearchResultCard key={chunk.chunkId} chunk={chunk} rank={index + 1} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
