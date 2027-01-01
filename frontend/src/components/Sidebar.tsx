import { useEffect, useRef } from 'react';
import type { ConnectionState } from '../types/health.ts';

export type NavSection = 'chat' | 'search' | 'documents';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'chat',
    label: 'Chat',
    icon: (
      <svg
        className="h-4 w-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    id: 'search',
    label: 'Semantic Search',
    icon: (
      <svg
        className="h-4 w-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
    ),
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: (
      <svg
        className="h-4 w-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
        <path d="M14 2v4a2 2 0 0 0 2 2h4" />
        <path d="M10 13H8" />
        <path d="M16 17H8" />
      </svg>
    ),
  },
];

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  healthState: ConnectionState;
  onRetryHealth: () => void;
  isOpen: boolean;
  onClose: (restoreFocus?: boolean) => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  healthState,
  onRetryHealth,
  isOpen,
  onClose,
}: SidebarProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose(true);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/70 md:hidden"
          onClick={() => onClose(true)}
          aria-hidden="true"
        />
      )}

      <aside
        id="workspace-sidebar"
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-150 md:visible md:static md:translate-x-0 ${
          isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 px-5 py-5">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">DevDocs AI</h1>
            <p className="mt-0.5 text-xs text-slate-400">RAG-Powered Developer Assistant</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => onClose(true)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 md:hidden"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectSection(item.id);
                  onClose(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  isActive
                    ? 'bg-slate-800 text-sky-400'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Backend Status
              </span>
              <button
                type="button"
                onClick={onRetryHealth}
                disabled={healthState.status === 'loading'}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {healthState.status === 'loading' ? 'Checking...' : 'Retry'}
              </button>
            </div>

            <div className="mt-2" role="status" aria-live="polite">
              {healthState.status === 'loading' && (
                <p className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
                  Checking...
                </p>
              )}

              {healthState.status === 'connected' && (
                <div className="space-y-0.5">
                  <p className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
                    Connected
                  </p>
                  <p className="truncate text-[11px] text-slate-400">{healthState.data.message}</p>
                </div>
              )}

              {healthState.status === 'error' && (
                <div className="space-y-0.5">
                  <p className="flex items-center gap-2 text-xs font-medium text-rose-400">
                    <span className="inline-block h-2 w-2 rounded-full bg-rose-400" />
                    Disconnected
                  </p>
                  <p className="truncate text-[11px] text-slate-400" title={healthState.error}>
                    {healthState.error}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
