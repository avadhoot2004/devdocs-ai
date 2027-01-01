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
5. **Custom MCP Server** (official MCP TypeScript SDK v2) exposing `search_documents`, `ask_documents`, and `get_document_chunks` over `stdio` by reusing the same services as the REST API.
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
| `GEMINI_TIMEOUT_MS` | `60000` | Request timeout for Gemini generation calls (returns `504 LLM_TIMEOUT`) |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | Gemini embedding model ID |
| `EMBEDDING_DIMENSIONS` | `768` | Output vector dimension (1–3072) |
| `CHROMA_HOST` | `localhost` | ChromaDB server hostname |
| `CHROMA_PORT` | `8000` | ChromaDB server port |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:3001` | Base URL of the backend API |

## Inspecting Stored Records

After uploading a document via `POST /api/documents/upload`, note the returned `documentId` and retrieve its stored chunks from ChromaDB:

```powershell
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
| `search_documents` | `SemanticRetrievalService` | Semantic search returning matching chunks, line ranges, metadata, and similarity scores |
| `ask_documents` | `DefaultRagService` | Grounded RAG answers with source citations and insufficient-context handling |
| `get_document_chunks` | `ChromaDocumentRepository` | Ordered chunk retrieval for a specific `documentId` (`DOCUMENT_NOT_FOUND` when absent) |

> **Live QA note (Phase 6E)**: Real stdio communication against ChromaDB and Gemini verified `search_documents`, `get_document_chunks`, and insufficient-context `ask_documents` handling. The grounded `ask_documents` LLM call encountered Gemini's transient upstream `503 UNAVAILABLE` and was verified to return a clean, redacted `[LLM_ERROR]` response.

## Development Phases

- [x] **Phase 0**: Git initialization and project documentation
- [x] **Phase 1**: TypeScript setup and infrastructure
- [x] **Phase 2**: Document ingestion and chunking
- [x] **Phase 3**: Embeddings and ChromaDB integration
- [x] **Phase 4**: Semantic retrieval and RAG implementation
- [x] **Phase 5**: React frontend and integration
- [x] **Phase 6**: Custom MCP server, tools, stdio integration harness, and live QA
- [ ] **Phase 7**: MCP client integration and final documentation

## Documentation

- [Architecture Overview](docs/architecture.md)

## Security Principles

- Never commit `.env` files, API keys, or credentials.
- Never expose Gemini credentials to the frontend.
- Redact API keys from upstream error messages.
- Validate uploaded file types, file sizes, and MCP tool inputs.
- Avoid arbitrary filesystem access and sanitize error responses.

## Commit Tracker

Target: **20–25 meaningful conventional commits**.

| # | Commit | Phase |
| --- | --- | --- |
| 1 | `chore: initialize DevDocs AI project` | Phase 0 |
| 2 | `chore: configure backend TypeScript Express server and env validation` | Phase 1 |
| 3 | `test: add backend health, error handling, and env validation tests` | Phase 1 |
| 4 | `chore: scaffold React Vite TypeScript frontend with Tailwind CSS` | Phase 1 |
| 5 | `test: add frontend rendering and health status tests` | Phase 1 |
| 6 | `docs: add root scripts and Phase 1 setup guide` | Phase 1 |
| 7 | `chore: add multer dependency for in-memory file uploads` | Phase 2 |
| 8 | `feat: add file validation, text extraction, and line-aware chunker` | Phase 2 |
| 9 | `feat: add document ingestion service and upload endpoint` | Phase 2 |
| 10 | `test: add Phase 2 ingestion and upload API tests` | Phase 2 |
