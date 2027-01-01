import type { SearchFilterValues } from '../../hooks/useSearch.ts';
import type { QueryTaskType } from '../../types/search.ts';

interface SearchFiltersProps {
  filters: SearchFilterValues;
  disabled: boolean;
  onChange: (next: SearchFilterValues) => void;
}

export function SearchFilters({ filters, disabled, onChange }: SearchFiltersProps) {
  return (
    <div className="grid gap-3 border-t border-slate-800 pt-3 sm:grid-cols-3">
      <div className="space-y-1">
        <label
          htmlFor="search-topk-select"
          className="block text-[11px] font-medium uppercase tracking-wide text-slate-400"
        >
          Top-K Results
        </label>
        <input
          id="search-topk-select"
          type="number"
          min={1}
          max={20}
          step={1}
          disabled={disabled}
          value={filters.topK}
          onChange={(e) => {
            const parsed = Number.parseInt(e.target.value, 10);
            const clamped = Number.isNaN(parsed) ? 1 : Math.min(20, Math.max(1, parsed));
            onChange({ ...filters, topK: clamped });
          }}
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-60"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="search-task-type"
          className="block text-[11px] font-medium uppercase tracking-wide text-slate-400"
        >
          Task Type
        </label>
        <select
          id="search-task-type"
          disabled={disabled}
          value={filters.taskType}
          onChange={(e) =>
            onChange({ ...filters, taskType: e.target.value as QueryTaskType })
          }
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-60"
        >
          <option value="RETRIEVAL_QUERY">General Docs (RETRIEVAL_QUERY)</option>
          <option value="CODE_RETRIEVAL_QUERY">Code Search (CODE_RETRIEVAL_QUERY)</option>
        </select>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="search-min-similarity"
          className="block text-[11px] font-medium uppercase tracking-wide text-slate-400"
        >
          Min Similarity (optional)
        </label>
        <input
          id="search-min-similarity"
          type="number"
          min={-1}
          max={1}
          step="0.05"
          disabled={disabled}
          placeholder="No filter (-1 to 1)"
          value={filters.minSimilarity}
          onChange={(e) => onChange({ ...filters, minSimilarity: e.target.value })}
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none disabled:opacity-60"
        />
      </div>
    </div>
  );
}
