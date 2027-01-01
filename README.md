# DevDocs AI

**RAG-Powered Developer Assistant with a Custom MCP Server**

DevDocs AI is a full-stack TypeScript application that helps developers upload source code and documentation files, search them semantically, inspect stored chunks, and ask grounded questions with numbered source citations. Instead of manually grepping through documentation or pasting large files into prompts, developers index `.ts`, `.js`, `.md`, and `.txt` files once into a persistent ChromaDB vector store and query them either through the React web interface, the Express REST API, or a custom **Model Context Protocol (MCP)** server over `stdio`.

> **Status:** Complete through Phases 0–7 (intended for local or private developer use).

---

## Key Features

- **Multi-file document upload** — Upload up to 10 files per request (max 2 MB per file) via drag-and-drop or file picker.
- **Supported file types** — `.ts`, `.js`, `.md`, and `.txt`.
- **Strict file validation** — Filename path-traversal sanitization, null-byte rejection, extension and MIME validation, fatal UTF-8 decoding, and binary control-character detection.
- **Line-aware overlapping chunking** — Preserves exact `startLine` / `endLine` metadata with configurable chunk size (default `1200` chars) and overlap (default `200` chars), plus guaranteed slicing for long single lines.
- **Gemini embeddings** — Uses `@google/genai` with `gemini-embedding-001` (768 dimensions, L2-normalized for cosine similarity).
- **Persistent vector storage** — Stores chunk text, embeddings, and metadata in ChromaDB via Docker Compose with a named volume (`devdocs-chroma-data`).
- **Semantic search** — Natural-language and code-oriented retrieval (`RETRIEVAL_QUERY` / `CODE_RETRIEVAL_QUERY`) with configurable `topK` (`1–20`) and `minSimilarity` (`-1` to `1`).
- **Grounded RAG question answering** — Builds citation-enforced prompts using retrieved chunks and handles insufficient-context queries without making unnecessary LLM calls.
- **Source citations** — Interactive numbered citations (`[1]`, `[2]`, …) linked to exact filenames and line ranges.
- **Persistent document listing** — Hydrates indexed documents from `GET /api/documents` on load and after browser refresh, aggregated directly from ChromaDB metadata.
- **Document chunk inspection** — View ordered stored chunks with exact chunk indices and line ranges.
- **Custom MCP server (4 tools)** — Exposes `list_documents`, `search_documents`, `ask_documents`, and `get_document_chunks` over `stdio` by reusing the shared backend services.
- **Responsive frontend** — React 19 + Tailwind CSS v4 shell with preserved tab state across navigation, loading/empty/error states, SVG favicon, and accessible mobile drawer (`Escape` dismissal, focus movement/restoration, hidden closed-state isolation).

---

## Technology Stack

| Layer | Technologies & Key Dependencies |
| --- | --- |
| **Frontend** | React `19`, Vite `6`, TypeScript `5.8`, Tailwind CSS `4` |
| **Backend** | Node.js `20+` (verified on `22.20.0`), Express `5.1`, TypeScript `5.8` (strict ESM / `NodeNext`), Multer `2.5`, Zod `4.6.7` (using `zod/v3` compat for existing route schemas) |
| **AI & Embeddings** | `@google/genai` `^3.12.0`, `gemini-3.8-flash` (LLM), `gemini-embedding-001` (768-dim L2-normalized embeddings) |
| **Vector Database** | ChromaDB (`chromadb` `^3.5.0` JS client, `chromadb/chroma:1.0.15` Docker image) |
| **MCP** | `@modelcontextprotocol/server` `2.6.0`, `@modelcontextprotocol/client` `2.6.0` (`stdio` transport) |
| **Testing & Tooling** | Vitest `3`, Supertest `7`, React Testing Library `16`, jsdom `26`, `tsx` |

> TypeScript/JavaScript only — no Python application code is used.

---

## System Architecture

Both the Express HTTP server and the standalone MCP `stdio` server are thin transport adapters over the same Express-independent business logic, composed through the shared `createCoreServices()` factory in `backend/src/services/createServices.ts`.

```mermaid
flowchart TB
  subgraph Clients["Clients"]
    UI["React Web App (Vite)"]
    HTTP["REST API Consumers"]
    MCPHost["Local MCP Client (stdio)"]
  end

  subgraph Backend["Backend (Node.js / TypeScript ESM)"]
    Express["Express API (src/app.ts)"]
    McpSrv["MCP Server (src/mcp/server.ts)"]
    Factory["Shared Composition Root (createCoreServices)"]

    Ingest["Document Ingestion Service"]
    Retrieval["Semantic Retrieval Service"]
    RAG["RAG Service + Prompt Builder"]
    Embed["Gemini Embedding Client"]
    LLM["Gemini LLM Client"]
    Repo["Chroma Document Repository"]
  end

  subgraph External["External Services"]
    Gemini["Google Gemini API"]
    Chroma["ChromaDB (Docker Volume)"]
  end

  UI --> Express
  HTTP --> Express
  MCPHost <-->|"JSON-RPC over stdio"| McpSrv

  Express --> Factory
  McpSrv --> Factory
  Express --> Ingest

  Factory --> Retrieval
  Factory --> RAG
  Factory --> Embed
  Factory --> LLM
  Factory --> Repo

  Ingest --> Embed
  Ingest --> Repo
  Retrieval --> Embed
  Retrieval --> Repo
  RAG --> Retrieval
  RAG --> LLM

  Embed --> Gemini
  LLM --> Gemini
  Repo --> Chroma
```

---

## How RAG Works

DevDocs AI separates document indexing from querying. Both pipelines rely on chunk metadata (`documentId`, `filename`, `chunkIndex`, `startLine`, `endLine`) so every search result and AI answer can point back to exact source lines instead of returning opaque text snippets.

```mermaid
flowchart LR
  subgraph Ingestion["Ingestion Pipeline"]
    A["File Upload"] --> B["Validation & UTF-8 Check"]
    B --> C["Line-Aware Chunking"]
    C --> D["Gemini Embeddings (768-dim, L2)"]
    D --> E["ChromaDB Collection (devdocs)"]
  end

  subgraph Query["Query Pipeline"]
    Q["Developer Question"] --> QE["Query Embedding"]
    QE --> S["Cosine Similarity Search"]
    S --> Ctx["Deduplicated Context + Line Refs"]
    Ctx --> P["Grounded Prompt Builder"]
    P --> G["Gemini LLM"]
    G --> R["Answer + Numbered Citations"]
  end

  E -.->|"Stored vectors & metadata"| S
```

When similarity search returns no matching chunks (for example, after applying `minSimilarity`), `DefaultRagService` returns a safe insufficient-context response immediately without invoking Gemini.

---

## MCP Integration

The **Model Context Protocol (MCP)** lets external AI clients discover and call DevDocs AI capabilities dynamically. DevDocs AI implements a custom MCP server using the official TypeScript SDK v2 (`@modelcontextprotocol/server` `2.6.0`) over **`stdio` transport**:

- **Why `stdio`:** Simple, zero-port local integration compatible with desktop AI clients and CLI hosts. `stdout` carries exclusively MCP JSON-RPC messages; all diagnostics are routed to `stderr`.
- **Shared services:** Every tool calls the same `createCoreServices()` dependencies used by Express — no duplicated retrieval, embedding, or RAG logic.
- **Environment loading:** `backend/src/mcp/server.ts` resolves `backend/.env` relative to `import.meta.url` so it works regardless of the host's working directory, without overriding host-provided environment variables.
- **Transport scope:** Only `stdio` transport is implemented. Remote HTTP MCP transport is not currently supported.

### Exposed MCP Tools

| Tool | Backing Service | Key Inputs | Output Summary |
| --- | --- | --- | --- |
| `list_documents` | `ChromaDocumentRepository.listDocuments` | *(none)* | `{ count, documents: [{ documentId, filename, chunkCount }] }` |
| `search_documents` | `SemanticRetrievalService.retrieve` | `query` (required), `topK` (`1–20`), `minSimilarity` (`-1..1`), `taskType` | `{ query, totalFound, results: [{ chunkId, documentId, filename, chunkIndex, startLine, endLine, content, distance, similarity }] }` |
| `ask_documents` | `DefaultRagService.answerQuestion` | `question` (required), `topK` (`1–20`), `minSimilarity` (`-1..1`) | `{ question, answer, hasSufficientContext, sources: [{ sourceId, filename, chunkIndex, startLine, endLine }] }` |
| `get_document_chunks` | `ChromaDocumentRepository.getChunksByDocumentId` | `documentId` (required) | `{ documentId, chunkCount, chunks: [{ chunkId, documentId, filename, chunkIndex, startLine, endLine, content }] }` (`DOCUMENT_NOT_FOUND` if absent) |

Expected domain failures (`DOCUMENT_NOT_FOUND`, `VECTOR_STORE_UNAVAILABLE`, `VECTOR_STORE_ERROR`, `EMBEDDING_TIMEOUT`, `LLM_TIMEOUT`, `LLM_ERROR`) return structured `isError: true` tool results with API key redaction. Unknown tool names return a JSON-RPC `ProtocolError`.

### Local MCP Client Configuration Example

Build the backend first (`npm run build:backend`), then configure your local MCP host to launch `backend/dist/mcp/server.js`:

```json
{
  "mcpServers": {
    "devdocs-ai": {
      "command": "node",
      "args": ["d:/DEVDOCS AI/backend/dist/mcp/server.js"],
      "env": {
        "CHROMA_HOST": "localhost",
        "CHROMA_PORT": "8000"
      }
    }
  }
}
```

Replace the path with your local checkout path. `GEMINI_API_KEY` can either be supplied through `backend/.env` or injected via the host's `env` block.

---

## Project Structure

```text
devdocs-ai/
├── backend/
│   ├── src/
│   │   ├── config/env.ts                  # Zod-validated environment config
│   │   ├── embeddings/                    # Gemini embedding client & types
│   │   ├── ingestion/                     # Validator, UTF-8 extractor, chunker
│   │   ├── llm/                           # Gemini LLM client & RAG prompt builder
│   │   ├── mcp/
│   │   │   ├── tools/                     # list_documents, search_documents, ask_documents, get_document_chunks
│   │   │   ├── createMcpServer.ts         # Testable McpServer factory
│   │   │   ├── errors.ts                  # Safe MCP error mapping & redaction
│   │   │   └── server.ts                  # Executable stdio entry point
│   │   ├── retrieval/                     # Semantic retrieval service
│   │   ├── routes/                        # Express REST routers
│   │   ├── services/                      # createServices, ingestion, RAG orchestration
│   │   ├── utils/                         # AppError & Express error handler
│   │   ├── vectorstore/                   # ChromaDB connection & repository
│   │   ├── app.ts                         # Express app factory
│   │   └── server.ts                      # HTTP entry point
│   ├── tests/                             # Unit, route, and stdio MCP integration tests
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/                    # Sidebar, chat, documents, search UI
│   │   ├── hooks/                         # useBackendHealth, useChat, useDocuments, useSearch
│   │   ├── pages/                         # ChatPage, SearchPage, DocumentsPage
│   │   ├── services/                      # Typed API clients
│   │   ├── test/                          # Vitest + React Testing Library specs
│   │   ├── types/                         # Shared frontend response types
│   │   ├── App.tsx                        # Responsive shell with preserved tab state
│   │   └── main.tsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── docs/architecture.md
├── docker-compose.yml                     # Persistent ChromaDB service
├── package.json                           # Root convenience scripts
└── README.md
```

---

## Local Setup (Windows PowerShell)

### Prerequisites

- **Node.js** `20+` (verified on `v22.20.0`)
- **npm** `10+` (verified on `10.9.3`)
- **Docker** & **Docker Compose** (for persistent ChromaDB)
- **Google Gemini API key** (for embeddings and answer generation)

### 1. Clone and install dependencies

```powershell
git clone <repository-url>
cd "DEVDOCS AI"

npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure environment files

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Edit `backend/.env` and set your `GEMINI_API_KEY`. Never commit `.env` files.

### 3. Start ChromaDB

```powershell
docker compose up -d
docker compose ps
curl http://localhost:8000/api/v2/heartbeat
```

To stop ChromaDB without deleting stored vectors:

```powershell
docker compose down
```

### 4. Start backend and frontend

```powershell
# Terminal 1 — Backend (http://localhost:3001)
npm run dev:backend

# Terminal 2 — Frontend (http://localhost:5173)
npm run dev:frontend
```

### 5. Build and start the MCP server (optional)

```powershell
npm run build:backend
npm run mcp:start
```

---

## Environment Variables

### Backend (`backend/.env`)

Reference from `backend/.env.example`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3001` | HTTP port for the Express server (`1–65535`) |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `FRONTEND_URL` | No | `http://localhost:5173` | Allowed CORS origin for the frontend |
| `GEMINI_API_KEY` | Yes (for AI features) | *(none)* | Google Gemini API key (never exposed to frontend) |
| `GEMINI_MODEL` | No | `gemini-3.8-flash` | Gemini model used for grounded RAG answers |
| `GEMINI_TIMEOUT_MS` | No | `60000` | Timeout in ms for Gemini LLM (`504 LLM_TIMEOUT`) and embedding (`504 EMBEDDING_TIMEOUT`) requests |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` | Gemini embedding model ID |
| `EMBEDDING_DIMENSIONS` | No | `768` | Output embedding vector dimensions (`1–3072`) |
| `CHROMA_HOST` | No | `localhost` | ChromaDB server hostname |
| `CHROMA_PORT` | No | `8000` | ChromaDB server port |

### Frontend (`frontend/.env`)

Reference from `frontend/.env.example`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No | `http://localhost:3001` | Base URL of the DevDocs AI Express backend |

---

## REST API Reference

Error responses share a consistent shape:

```json
{
  "status": "error",
  "code": "ERROR_CODE",
  "message": "Human-readable description"
}
```

### `GET /api/health`

```json
{
  "status": "ok",
  "message": "DevDocs AI backend is running"
}
```

### `POST /api/documents/upload`

Accepts `multipart/form-data` with field name `files` (`.ts`, `.js`, `.md`, `.txt`, max 2 MB per file, max 10 files).

Returns `201 Created`:

```json
{
  "status": "ok",
  "count": 1,
  "documents": [
    {
      "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
      "filename": "errors.ts",
      "extension": ".ts",
      "totalCharacters": 312,
      "chunkCount": 1,
      "chunks": [
        {
          "chunkId": "8c652ad0-2d9b-466c-92a3-b308997a18f3:chunk:0",
          "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
          "filename": "errors.ts",
          "chunkIndex": 0,
          "content": "export class AppError extends Error { ... }",
          "startLine": 1,
          "endLine": 12
        }
      ],
      "storageStatus": "stored"
    }
  ]
}
```

### `GET /api/documents`

Returns persisted documents aggregated from ChromaDB metadata:

```json
{
  "status": "ok",
  "count": 1,
  "documents": [
    {
      "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
      "filename": "errors.ts",
      "chunkCount": 1
    }
  ]
}
```

### `GET /api/documents/:documentId/chunks`

Returns ordered stored chunks for a document (`404 DOCUMENT_NOT_FOUND` if none exist):

```json
{
  "status": "ok",
  "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
  "chunkCount": 1,
  "chunks": [
    {
      "chunkId": "8c652ad0-2d9b-466c-92a3-b308997a18f3:chunk:0",
      "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
      "filename": "errors.ts",
      "chunkIndex": 0,
      "startLine": 1,
      "endLine": 12,
      "content": "export class AppError extends Error { ... }"
    }
  ]
}
```

### `POST /api/search`

Request body:

```json
{
  "query": "AppError statusCode",
  "topK": 5,
  "minSimilarity": 0.5,
  "taskType": "CODE_RETRIEVAL_QUERY"
}
```

`topK`, `minSimilarity`, and `taskType` (`RETRIEVAL_QUERY` | `CODE_RETRIEVAL_QUERY`) are optional. Returns `200 OK`:

```json
{
  "query": "AppError statusCode",
  "totalFound": 1,
  "results": [
    {
      "chunkId": "8c652ad0-2d9b-466c-92a3-b308997a18f3:chunk:0",
      "documentId": "8c652ad0-2d9b-466c-92a3-b308997a18f3",
      "filename": "errors.ts",
      "chunkIndex": 0,
      "startLine": 1,
      "endLine": 12,
      "content": "export class AppError extends Error { ... }",
      "distance": 0.2149,
      "similarity": 0.7851
    }
  ]
}
```

### `POST /api/chat`

Request body (`topK` and `minSimilarity` optional):

```json
{
  "question": "What fields does AppError define?",
  "topK": 5
}
```

Returns `200 OK`:

```json
{
  "question": "What fields does AppError define?",
  "answer": "AppError defines statusCode and code fields [1].",
  "sources": [
    {
      "sourceId": 1,
      "filename": "errors.ts",
      "chunkIndex": 0,
      "startLine": 1,
      "endLine": 12
    }
  ],
  "hasSufficientContext": true
}
```

---

## Testing & Builds

From the repository root:

```powershell
# Run tests
npm run test:backend
npm run test:frontend
npm test

# Production builds
npm run build:backend
npm run build:frontend
npm run build
```

Latest verified automated results:
- **Backend:** 17 test files, **143 tests passing** (unit, Express API, and MCP `InMemoryTransport` + `StdioClientTransport` integration tests).
- **Frontend:** 12 test files, **62 tests passing** (hooks, components, pages, tab-state preservation, and mobile drawer accessibility).
- **Builds:** Both backend `tsc` (strict ESM / `NodeNext`) and frontend `tsc -b && vite build` succeed cleanly.

> On Windows, run `npm run test:backend` and `npm run test:frontend` sequentially to avoid CPU contention affecting 5-second subprocess test timeouts.

---

## Security & Reliability

- **File validation:** Extension/MIME checks, filename path-traversal stripping, strict UTF-8 decoding, binary control-character rejection, and 2 MB / 10-file limits.
- **API key protection:** Gemini credentials live only in the backend environment and are never exposed to the frontend.
- **Error redaction:** `GeminiLlmClient`, `GeminiEmbeddingClient`, and `mcp/errors.ts` redact `key=...` and `AIza...` patterns from error messages. Internal stack traces are never sent to API or MCP callers.
- **Timeout protection:** Both `GeminiLlmClient` and `GeminiEmbeddingClient` enforce `GEMINI_TIMEOUT_MS` (default `60000` ms) using `AbortController` + `abortSignal` with `finally` timer cleanup (`504 LLM_TIMEOUT` / `504 EMBEDDING_TIMEOUT`).
- **No automatic retries:** Transient upstream failures surface cleanly rather than triggering hidden retry storms.
- **ChromaDB persistence:** Docker Compose stores vectors in the named volume `devdocs-chroma-data`. Multi-file uploads perform best-effort rollback if a subsequent write fails.

---

## Known Limitations

- **Single-turn chat:** Each `POST /api/chat` and `ask_documents` call queries ChromaDB independently without conversational memory.
- **Local `stdio` MCP only:** Remote HTTP/SSE MCP transport is not implemented.
- **No auth or rate limiting:** Intended for local or private developer use; public HTTP exposure requires authentication and rate limiting.
- **Full metadata scan on document listing:** `listDocuments()` retrieves metadata for all chunks (`include: ['metadatas']`) without text/vectors; very large collections may need pagination.
- **No upload deduplication:** Re-uploading the same filename creates a new `documentId` and stores duplicate chunks.
- **Gemini upstream availability:** `generateContent` can occasionally return transient `503 UNAVAILABLE` under high demand (handled cleanly as `[LLM_ERROR]`).
- **Mobile drawer focus:** Handles `Escape` dismissal, backdrop click, focus-on-open, focus-restore-on-close, and closed-state invisibility, without a full modal `Tab` focus trap.
- **Local ChromaDB TLS:** `ssl: false` is configured for local Docker Compose.

---

## Future Improvements

- Authentication, authorization, and rate limiting for multi-user or hosted deployments.
- Multi-turn conversational memory with follow-up question rewriting.
- Remote MCP transport (Streamable HTTP) alongside `stdio`.
- Content-hash deduplication on document upload and document deletion UI.
- Paginated document listing and configurable `CHROMA_SSL` support.
- Optional retry/backoff policy or fallback handling for transient upstream AI `503` errors.

---

## Project Status & Git History

DevDocs AI is **complete through Phases 0–7**:

- **Phase 0:** Git initialization and project documentation
- **Phase 1:** TypeScript Express backend and React/Vite frontend scaffolding
- **Phase 2:** Document ingestion, validation, extraction, and line-aware chunking
- **Phase 3:** Gemini embeddings and persistent ChromaDB storage
- **Phase 4:** Semantic retrieval and grounded RAG service
- **Phase 5:** React frontend (upload, chunk viewer, chat citations, semantic search)
- **Phase 6:** Custom MCP server (SDK v2), stdio tools, integration harness, and live QA
- **Phase 7:** Embedding timeouts, persistent document listing, frontend quality/a11y, and final QA

Additional architecture notes are in [docs/architecture.md](docs/architecture.md). View the complete commit history with:

```powershell
git log --oneline
```
