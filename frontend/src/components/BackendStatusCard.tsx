import type { ConnectionState } from '../types/health.ts';

interface BackendStatusCardProps {
  state: ConnectionState;
  onRetry: () => void;
}

export function BackendStatusCard({ state, onRetry }: BackendStatusCardProps) {
  return (
    <section
      aria-label="Backend connection status"
      className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 shadow-sm"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Backend Connection
        </h2>
        <button
          type="button"
          onClick={onRetry}
          disabled={state.status === 'loading'}
          className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {state.status === 'loading' ? 'Checking...' : 'Retry'}
        </button>
      </div>

      <div className="mt-4" role="status" aria-live="polite">
        {state.status === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-slate-300">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
            Checking backend health...
          </p>
        )}

        {state.status === 'connected' && (
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-400">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
              Connected
            </p>
            <p className="text-sm text-slate-300">{state.data.message}</p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-medium text-rose-400">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-400" />
              Disconnected
            </p>
            <p className="text-sm text-slate-300">{state.error}</p>
          </div>
        )}
      </div>
    </section>
  );
}
