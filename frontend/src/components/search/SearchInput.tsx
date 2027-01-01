interface SearchInputProps {
  value: string;
  isLoading: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function SearchInput({ value, isLoading, onChange, onSubmit }: SearchInputProps) {
  const canSubmit = !isLoading && value.trim().length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) {
          onSubmit();
        }
      }}
      className="flex flex-col gap-2 sm:flex-row"
    >
      <label htmlFor="semantic-search-input" className="sr-only">
        Search indexed documents
      </label>

      <input
        id="semantic-search-input"
        type="search"
        value={value}
        disabled={isLoading}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search code or documentation semantically..."
        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      />

      <button
        type="submit"
        disabled={!canSubmit}
        className="shrink-0 rounded-lg bg-sky-400 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? 'Searching...' : 'Search'}
      </button>
    </form>
  );
}
