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

## Proposed Repository Structure

```text
devdocs-ai/
├── backend/
│   └── src/
│       ├── config/        # Environment validation & typed config
│       ├── ingestion/     # File validation, text extraction, line-aware chunking
│       ├── embeddings/    # Gemini embedding client wrapper
│       ├── vectorstore/   # ChromaDB client & collection repository
│       ├── retrieval/     # Shared semantic search & ranking service
│       ├── llm/           # Prompt construction & Gemini generation client
│       ├── mcp/           # Custom MCP server (search_docs tool)
│       ├── routes/        # Express HTTP route handlers
│       ├── services/      # Orchestration (document pipeline, RAG service)
│       ├── utils/         # Shared helpers, errors, logger
│       └── server.ts      # Express app entry point
├── frontend/
│   └── src/
│       ├── components/    # Reusable UI components
│       ├── pages/         # Document Management & AI Chat views
│       ├── services/      # Typed API client
│       ├── hooks/         # React data/state hooks
│       ├── types/         # Shared frontend TypeScript interfaces
│       ├── App.tsx
│       └── main.tsx
├── docs/
│   └── architecture.md
├── .gitignore
└── README.md
```

## Key Architectural Decisions

1. **Line-aware overlapping chunking**: Code and documentation chunks store `documentId`, `documentName`, `chunkId`, `content`, `startLine`, `endLine`, and upload metadata so every answer links back to exact source lines.
2. **Single retrieval service**: Both `POST /api/chat` (via the RAG service) and the MCP `search_docs` tool call the same retrieval service to avoid drift between chat answers and MCP tool output.
3. **Graceful empty-context handling**: When ChromaDB returns no sufficiently relevant chunks, the RAG layer explicitly reports insufficient context rather than fabricating an answer.
4. **Strict boundary validation**: External inputs (uploaded files, HTTP payloads, environment variables, MCP tool arguments) are validated at the edge.
