# DevDocs AI

**RAG-Powered Developer Assistant with Custom MCP Server**

DevDocs AI is a full-stack TypeScript web application that lets developers upload source-code and documentation files (`.ts`, `.js`, `.md`, `.txt`), ask questions about their contents, and receive grounded, AI-generated answers with source references, retrieved chunks, and similarity scores.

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
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| AI / Embeddings | Google Gemini API, Gemini Embedding API |
| Vector Store | ChromaDB |
| MCP | Official MCP TypeScript SDK |
| Testing | Vitest + API/integration testing tools |

> No Python application code is used in this project.

## Development Phases

- [x] **Phase 0**: Git initialization and project documentation
- [ ] **Phase 1**: TypeScript setup and infrastructure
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
