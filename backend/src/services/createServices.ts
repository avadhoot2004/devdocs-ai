import type { EnvConfig } from '../config/env.js';
import { GeminiEmbeddingClient } from '../embeddings/embeddingClient.js';
import { GeminiLlmClient } from '../llm/geminiClient.js';
import type { LlmService } from '../llm/types.js';
import { SemanticRetrievalService } from '../retrieval/retrievalService.js';
import type { RetrievalService } from '../retrieval/types.js';
import { ChromaConnectionManager } from '../vectorstore/chromaClient.js';
import { ChromaDocumentRepository } from '../vectorstore/documentRepository.js';
import type { IngestionPipelineDependencies } from './documentIngestion.service.js';
import { DefaultRagService, type RagService } from './rag.service.js';

export type CoreServicesConfig = Partial<
  Pick<
    EnvConfig,
    | 'GEMINI_API_KEY'
    | 'GEMINI_MODEL'
    | 'GEMINI_TIMEOUT_MS'
    | 'GEMINI_EMBEDDING_MODEL'
    | 'EMBEDDING_DIMENSIONS'
    | 'CHROMA_HOST'
    | 'CHROMA_PORT'
  >
>;

export interface CoreServices extends IngestionPipelineDependencies {
  retrievalService: Pick<RetrievalService, 'retrieve'>;
  llmService: Pick<LlmService, 'generateAnswer'>;
  ragService: Pick<RagService, 'answerQuestion'>;
}

/**
 * Shared dependency composition root reused by both the Express API
 * and the stdio MCP server. Supports partial injection for testing.
 */
export function createCoreServices(
  config: CoreServicesConfig,
  injectedDeps?: Partial<CoreServices>,
): CoreServices {
  const embeddingService =
    injectedDeps?.embeddingService ??
    new GeminiEmbeddingClient({
      apiKey: config.GEMINI_API_KEY,
      model: config.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001',
      dimensions: config.EMBEDDING_DIMENSIONS ?? 768,
      timeoutMs: config.GEMINI_TIMEOUT_MS,
    });

  const vectorRepository =
    injectedDeps?.vectorRepository ??
    new ChromaDocumentRepository(
      new ChromaConnectionManager({
        host: config.CHROMA_HOST ?? 'localhost',
        port: config.CHROMA_PORT ?? 8000,
      }),
    );

  const retrievalService =
    injectedDeps?.retrievalService ??
    new SemanticRetrievalService({
      embeddingService,
      vectorRepository,
    });

  const llmService =
    injectedDeps?.llmService ??
    new GeminiLlmClient({
      apiKey: config.GEMINI_API_KEY,
      model: config.GEMINI_MODEL ?? 'gemini-3.8-flash',
      timeoutMs: config.GEMINI_TIMEOUT_MS,
    });

  const ragService =
    injectedDeps?.ragService ??
    new DefaultRagService({
      retrievalService,
      llmService,
    });

  return {
    embeddingService,
    vectorRepository,
    retrievalService,
    llmService,
    ragService,
  };
}
