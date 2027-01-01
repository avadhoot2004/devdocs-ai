# DevDocs AI

**RAG-Powered Developer Assistant with Custom MCP Server**

DevDocs AI is a full-stack TypeScript web application that lets developers upload source-code and documentation files (`.ts`, `.js`, `.md`, `.txt`), ask questions about their contents, and receive grounded, AI-generated answers with source references, retrieved chunks, and similarity scores.

## Prerequisites

- **Node.js** 20+ (verified on `v22.20.0`)
- **npm** 10+ (verified on `10.9.3`)
- **Docker** & **Docker Compose** (for running persistent ChromaDB locally)
- **Git**
- **Google Gemini API key** (for generating vector embeddings)

## Objectives

1. **Retrieval-Augmented Generation (RAG)** over uploaded code and docs.
2. **Google Gemini API** integration for answer generation.
3. **Gemini Embedding API** integration (`@google/genai`, `gemini-embedding-001`, 768 dims).
4. **ChromaDB** for persistent vector storage and semantic retrieval.
5. **Custom MCP Server** (official MCP TypeScript SDK v2) exposing `list_documents`, `search_documents`, `ask_documents`, and `get_document_chunks` over `stdio` by reusing the same services as the REST API.
6. **MCP-compatible client integration** demonstrating real tool discovery and invocation.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS v4 |
| Backend | Node.js, Express.js v5, TypeScript, Zod v4 (with `zod/v3` compat for existing routes), Multer |
| AI / Embeddings | `@google/genai`, `gemini-embedding-001` (768-dim, L2-normalized) |
| Vector Store | ChromaDB (`chromadb` v3 TypeScript client, Docker Compose) |
| MCP | `@modelcontextprotocol/server` v2.6.0 & `@modelcontextprotocol/client` v2.6.0 (`stdio` transport) |
| Testing | Vitest, Supertest, React Testing Library, jsdom |

> No Python application code is used in this project.

## Installation

Backend and frontend keep their dependencies completely separated so they can be developed independently:

```powershell
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

## Docker & ChromaDB Setup

ChromaDB runs via [docker-compose.yml](docker-compose.yml) using a pinned image (`chromadb/chroma:1.0.15`) and a named Docker volume (`devdocs-chroma-data`) so vectors survive container restarts:

```powershell
# Start ChromaDB in the background
docker compose up -d

# Check container status and health
docker compose ps

# Verify ChromaDB heartbeat
curl http://localhost:8000/api/v2/heartbeat

# Stop ChromaDB (preserves stored vectors in volume)
docker compose down

# Stop and DELETE all stored vectors (destructive)
docker compose down -v
```

## Environment Configuration

Copy the example environment files and adjust as needed (never commit `.env` files):

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

### Backend (`backend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | HTTP port for the Express server (1–65535) |
| `NODE_ENV` | `development` | `development`, `production`, or `test` |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin for the frontend |
| `GEMINI_API_KEY` | *(required for embeddings/chat)* | Google AI Studio API key (never expose to frontend) |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Gemini model used for grounded RAG answers |
| `GEMINI_TIMEOUT_MS` | `60000` | Request timeout for Gemini LLM (`504 LLM_TIMEOUT`) and embedding (`504 EMBEDDING_TIMEOUT`) calls |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Gemini embedding model ID |
| `EMBEDDING_DIMENSIONS` | `768` | Output vector dimension (1–3072) |
| `CHROMA_HOST` | `localhost` | ChromaDB server hostname |
| `CHROMA_PORT` | `8000` | ChromaDB server port |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:3001` | Base URL of the backend API |

## REST API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/documents` | List persisted documents from ChromaDB (`documentId`, `filename`, `chunkCount`) |
| `POST` | `/api/documents/upload` | Validate, chunk, embed, and store `.ts`, `.js`, `.md`, `.txt` files (max 2 MB, 10 files) |
| `GET` | `/api/documents/:documentId/chunks` | Retrieve ordered stored chunks for a document |
| `POST` | `/api/search` | Semantic vector search with optional `topK`, `minSimilarity`, and `taskType` |
| `POST` | `/api/chat` | Single-turn grounded RAG Q&A returning answer and source citations |

## Inspecting Stored Records

List indexed documents or inspect chunks for a specific `documentId`:

```powershell
curl http://localhost:3001/api/documents
curl http://localhost:3001/api/documents/<documentId>/chunks
```

## Development

Run both servers in separate terminals from the repo root (or inside `backend/` / `frontend/`):

```powershell
# Terminal 1 — ChromaDB
docker compose up -d

# Terminal 2 — Backend (http://localhost:3001)
npm run dev:backend

# Terminal 3 — Frontend (http://localhost:5173)
npm run dev:frontend
```

## Build & Test

From the repository root:

```powershell
npm test            # Run backend and frontend tests
npm run test:backend
npm run test:frontend

npm run build       # Build backend and frontend
npm run build:backend
npm run build:frontend
```

Production backend start:

```powershell
cd backend
npm start
```

## MCP Server (stdio)

Build the backend first, then start the standalone MCP server over `stdio` (diagnostics are written exclusively to `stderr`; `stdout` is reserved for MCP JSON-RPC):

```powershell
npm run build:backend
npm run mcp:start
```

The server loads `backend/.env` relative to the compiled module path (without overriding host-provided environment variables) and reuses the shared `createCoreServices()` factory with the Express API.

### Exposed MCP Tools

| Tool | Backing Service | Purpose |
| --- | --- | --- |
| `list_documents` | `ChromaDocumentRepository` | List persisted documents with `documentId`, `filename`, and `chunkCount` |
| `search_documents` | `SemanticRetrievalService` | Semantic search returning matching chunks, line ranges, metadata, and similarity scores |
| `ask_documents` | `DefaultRagService` | Grounded RAG answers with source citations and insufficient-context handling |
| `get_document_chunks` | `ChromaDocumentRepository` | Ordered chunk retrieval for a specific `documentId` (`DOCUMENT_NOT_FOUND` when absent) |

> **Live QA note**: Real stdio communication against ChromaDB and Gemini verified `list_documents`, `search_documents`, `get_document_chunks`, and insufficient-context `ask_documents` handling. Grounded `ask_documents` LLM generation encountered Gemini's transient upstream `503 UNAVAILABLE` and returned a clean, redacted `[LLM_ERROR]` response.

## Deployment Readiness & Known Limitations

- **Deployment scope**: Intended for **local or private developer use**. Public internet exposure requires adding authentication and rate limiting.
- **MCP transport**: Uses `stdio` transport for local MCP hosts; remote HTTP MCP transport is not implemented.
- **Chat**: Single-turn only (each question queries ChromaDB independently without conversation memory).
- **Document listing scale**: `listDocuments()` retrieves chunk metadata via `collection.get({ include: ['metadatas'] })` (without chunk text or vectors); very large collections may require pagination.
- **Upload deduplication**: Re-uploading the same filename creates a new `documentId`.
- **ChromaDB TLS**: `ssl: false` is configured for local Docker Compose (`CHROMA_SSL` would be needed for remote HTTPS instances).
- **Mobile drawer focus**: Handles `Escape` dismissal, backdrop click, focus-on-open, focus-restore-on-close, and hidden closed-state visibility, without a full modal Tab focus trap.
- **Upstream availability**: Gemini may occasionally return transient `503 UNAVAILABLE`; no automatic retries are configured.

## Development Phases

- [x] **Phase 0**: Git initialization and project documentation
- [x] **Phase 1**: TypeScript setup and infrastructure
- [x] **Phase 2**: Document ingestion and chunking
- [x] **Phase 3**: Embeddings and ChromaDB integration
- [x] **Phase 4**: Semantic retrieval and RAG implementation
- [x] **Phase 5**: React frontend and integration
- [x] **Phase 6**: Custom MCP server, tools, stdio integration harness, and live QA
- [x] **Phase 7**: Embedding timeouts, persistent document listing, frontend QA/a11y, and final verification

## Documentation

- [Architecture Overview](docs/architecture.md)

## Security Principles

- Never commit `.env` files, API keys, or credentials.
- Never expose Gemini credentials to the frontend.
- Redact API keys from upstream error messages.
- Validate uploaded file types, file sizes, and MCP tool inputs.
- Avoid arbitrary filesystem access and sanitize error responses.

## Git History

This repository uses conventional commits on `main`. View the complete history at any time with:

```powershell
git log --oneline
```
