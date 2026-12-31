# DevDocs AI — Architecture Overview

## High-Level Architecture

The core design principle is **shared business logic**: both the Express REST API and the custom MCP server consume the exact same retrieval service instead of duplicating RAG or vector search logic.

```mermaid
flowchart TD
    UI["React + Vite Frontend"] -->|REST API| API["Express API Server"]
    MCPClient["MCP-Compatible Client"] -->|MCP Protocol| MCP["Custom MCP Server"]

    API --> Ingest["Ingestion & Chunking"]
    Ingest --> Embed["Gemini Embedding Service"]
    Embed --> Chroma[("ChromaDB Vector Store")]

    API --> Retrieval["Shared Retrieval Service"]
    MCP -->|search_docs tool| Retrieval
    Retrieval --> Embed
    Retrieval --> Chroma

    API --> RAG["RAG / LLM Service"]
    RAG --> Retrieval
    RAG --> Gemini["Google Gemini API"]
```

## Phase 3: How Document Chunks Become Vectors

1. **Validate, Extract, Chunk** (`ingestion/`): Uploaded `.ts`, `.js`, `.md`, and `.txt` files are validated in memory, strictly decoded as UTF-8, normalized to LF, and split into line-aware overlapping chunks (~1,200 chars, ~200 char overlap) with 1-based `startLine` and `endLine`.
2. **Generate Embeddings** (`embeddings/embeddingClient.ts`):
   - Uses `@google/genai` with `gemini-embedding-001`.
   - Requests `outputDimensionality: 768` (configurable via `EMBEDDING_DIMENSIONS`).
   - Uses `taskType: 'RETRIEVAL_DOCUMENT'` for document chunks (and `RETRIEVAL_QUERY` / `CODE_RETRIEVAL_QUERY` for queries in Phase 4).
   - Batches requests (`batchSize = 32`) to respect API limits.
   - Applies **L2 normalization** for dimensions below `3072` so cosine distance works accurately in ChromaDB.
   - Validates vector count, dimension, and finite numbers, and redacts accidental API keys from upstream error messages.
3. **Persist in ChromaDB** (`vectorstore/`):
   - Collection name: **`devdocs`**.
   - Distance metric: **`cosine`** (`metadata: { 'hnsw:space': 'cosine' }`).
   - `embeddingFunction: null` (embeddings are computed externally via Gemini).
   - Stored scalar metadata per chunk: `documentId`, `filename`, `chunkIndex`, `startLine`, `endLine`.
   - Chunk IDs follow `${documentId}:chunk:${chunkIndex}`.
4. **Atomic Rollback on Multi-File Failure** (`services/documentIngestion.service.ts`):
   - All files are validated/extracted/chunked **before** calling Gemini.
   - Successfully persisted `documentId`s are tracked during batch insertion.
   - If any write fails mid-batch, previously stored documents in that request are deleted via `deleteByDocumentId()` before surfacing the error.

## Repository Structure

```text
devdocs-ai/
├── docker-compose.yml     # Persistent ChromaDB service (port 8000, named volume)
├── backend/
│   └── src/
│       ├── config/        # Environment validation & typed config (Zod)
│       ├── ingestion/     # File validation, text extraction, line-aware chunking
│       ├── embeddings/    # Gemini embedding client (@google/genai)
│       ├── vectorstore/   # ChromaDB client & repository (chromadb v3)
│       ├── routes/        # Express HTTP route handlers
│       ├── services/      # Orchestration (document ingestion pipeline)
│       ├── utils/         # Shared errors & centralized error handler
│       ├── app.ts         # Express app factory with DI support
│       └── server.ts      # Server startup entry point
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       ├── hooks/
│       ├── types/
│       ├── App.tsx
│       └── main.tsx
├── docs/
│   └── architecture.md
├── .gitignore
└── README.md
```

## Key Architectural Decisions

1. **Line-aware overlapping chunking**: Code and documentation chunks store `documentId`, `filename`, `chunkId`, `content`, `startLine`, and `endLine` so every answer links back to exact source lines.
2. **Externalized embeddings (`embeddingFunction: null`)**: ChromaDB stores pre-computed Gemini vectors directly without loading a local default embedding model.
3. **Narrow injectable interfaces**: Both `GeminiEmbeddingClient` and `ChromaDocumentRepository` depend on minimal TypeScript interfaces, keeping unit tests fast, deterministic, and independent of paid API calls.
4. **Strict boundary validation**: External inputs (uploaded files, HTTP payloads, environment variables, embedding responses, ChromaDB metadata) are validated at the edge.
