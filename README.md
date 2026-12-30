# DevDocs AI

**RAG-Powered Developer Assistant with Custom MCP Server**

DevDocs AI is a full-stack TypeScript web application that lets developers upload source-code and documentation files (`.ts`, `.js`, `.md`, `.txt`), ask questions about their contents, and receive grounded, AI-generated answers with source references, retrieved chunks, and similarity scores.

## Prerequisites

- **Node.js** 20+ (verified on `v22.20.0`)
- **npm** 10+ (verified on `10.9.3`)
- **Git**

## Objectives

1. **Retrieval-Augmented Generation (RAG)** over uploaded code and docs.
2. **Google Gemini API** integration for answer generation.
3. **Gemini Embedding API** integration for vector embeddings.
4. **ChromaDB** for vector storage and semantic retrieval.
5. **Custom MCP Server** (official MCP TypeScript SDK) exposing a `search_docs` tool that reuses the same retrieval service as the REST API.
6. **MCP-compatible client integration** demonstrating real tool discovery and invocation.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS v4 |
| Backend | Node.js, Express.js v5, TypeScript, Zod |
| AI / Embeddings | Google Gemini API, Gemini Embedding API *(planned Phase 3–4)* |
| Vector Store | ChromaDB *(planned Phase 3)* |
| MCP | Official MCP TypeScript SDK *(planned Phase 6)* |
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

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:3001` | Base URL of the backend API |

## Development

Run both servers in separate terminals from the repo root (or inside `backend/` / `frontend/`):

```powershell
# Terminal 1 — Backend (http://localhost:3001)
npm run dev:backend

# Terminal 2 — Frontend (http://localhost:5173)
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

## Development Phases

- [x] **Phase 0**: Git initialization and project documentation
- [x] **Phase 1**: TypeScript setup and infrastructure
- [ ] **Phase 2**: Document ingestion and chunking
- [ ] **Phase 3**: Embeddings and ChromaDB integration
- [ ] **Phase 4**: Semantic retrieval and RAG implementation
- [ ] **Phase 5**: React frontend and integration
- [ ] **Phase 6**: MCP server and client integration
- [ ] **Phase 7**: Testing, experiments and documentation

## Documentation

- [Initial Architecture](docs/architecture.md)

## Security Principles

- Never commit `.env` files, API keys, or credentials.
- Never expose Gemini credentials to the frontend.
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
