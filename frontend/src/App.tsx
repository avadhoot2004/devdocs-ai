import { useState } from 'react';
import { Sidebar, type NavSection } from './components/Sidebar.tsx';
import { useBackendHealth } from './hooks/useBackendHealth.ts';
import { ChatPage } from './pages/ChatPage.tsx';
import { DocumentsPage } from './pages/DocumentsPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';

function renderActivePage(section: NavSection) {
  switch (section) {
    case 'chat':
      return <ChatPage />;
    case 'search':
      return <SearchPage />;
    case 'documents':
      return <DocumentsPage />;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('chat');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { state: healthState, checkHealth } = useBackendHealth();

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        healthState={healthState}
        onRetryHealth={() => void checkHealth()}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3 md:hidden">
          <span className="text-sm font-semibold tracking-tight text-white">DevDocs AI</span>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={isMobileMenuOpen}
            className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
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
              <line x1="3" x2="21" y1="6" y2="6" />
              <line x1="3" x2="21" y1="12" y2="12" />
              <line x1="3" x2="21" y1="18" y2="18" />
            </svg>
          </button>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{renderActivePage(activeSection)}</main>
      </div>
    </div>
  );
}
