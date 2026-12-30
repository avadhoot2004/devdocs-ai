import { BackendStatusCard } from '../components/BackendStatusCard.tsx';
import { useBackendHealth } from '../hooks/useBackendHealth.ts';

export function HomePage() {
  const { state, checkHealth } = useBackendHealth();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="space-y-8">
        <header className="space-y-3">
          <p className="text-sm font-medium uppercase tracking-widest text-sky-400">
            Phase 1 Foundation
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-white">DevDocs AI</h1>
          <p className="max-w-xl text-base leading-relaxed text-slate-400">
            A RAG-powered developer assistant with Gemini embeddings, ChromaDB vector search, and a
            custom MCP server. Document ingestion and AI chat will be added in upcoming phases.
          </p>
        </header>

        <BackendStatusCard state={state} onRetry={() => void checkHealth()} />
      </div>
    </main>
  );
}
