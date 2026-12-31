import { buildRagPrompt } from '../llm/promptBuilder.js';
import type { LlmService } from '../llm/types.js';
import type { RetrievalOptions, RetrievalService } from '../retrieval/types.js';
import { AppError } from '../utils/errors.js';
import type { SimilarChunkRecord } from '../vectorstore/types.js';

export const INSUFFICIENT_CONTEXT_ANSWER =
  'I could not find sufficient relevant context in the uploaded documents to answer this question.';

export interface RagSource {
  sourceId: number;
  filename: string;
  chunkIndex: number;
  startLine: number;
  endLine: number;
}

export interface RagResponse {
  question: string;
  answer: string;
  sources: RagSource[];
  hasSufficientContext: boolean;
}

export interface RagDependencies {
  retrievalService: Pick<RetrievalService, 'retrieve'>;
  llmService: Pick<LlmService, 'generateAnswer'>;
}

export interface RagService {
  answerQuestion(question: string, options?: RetrievalOptions): Promise<RagResponse>;
}

function validateQuestion(question: string): string {
  const trimmed = question.trim();
  if (trimmed.length === 0) {
    throw new AppError('Question must not be empty', 400, 'INVALID_QUERY');
  }
  return trimmed;
}

/**
 * Removes exact duplicate chunks (same filename, chunkIndex, and line range)
 * while preserving distinct line ranges from the same file.
 */
function deduplicateChunks(chunks: SimilarChunkRecord[]): SimilarChunkRecord[] {
  const seen = new Set<string>();
  const unique: SimilarChunkRecord[] = [];

  for (const chunk of chunks) {
    const key = `${chunk.filename}:${chunk.chunkIndex}:${chunk.startLine}-${chunk.endLine}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(chunk);
  }

  return unique;
}

function buildSources(chunks: SimilarChunkRecord[]): RagSource[] {
  return chunks.map((chunk, index) => ({
    sourceId: index + 1,
    filename: chunk.filename,
    chunkIndex: chunk.chunkIndex,
    startLine: chunk.startLine,
    endLine: chunk.endLine,
  }));
}

export class DefaultRagService implements RagService {
  private readonly retrievalService: RagDependencies['retrievalService'];
  private readonly llmService: RagDependencies['llmService'];

  constructor(deps: RagDependencies) {
    this.retrievalService = deps.retrievalService;
    this.llmService = deps.llmService;
  }

  async answerQuestion(question: string, options?: RetrievalOptions): Promise<RagResponse> {
    const normalizedQuestion = validateQuestion(question);
    const retrievalResult = await this.retrievalService.retrieve(normalizedQuestion, options);

    if (retrievalResult.results.length === 0) {
      return {
        question: normalizedQuestion,
        answer: INSUFFICIENT_CONTEXT_ANSWER,
        sources: [],
        hasSufficientContext: false,
      };
    }

    const uniqueChunks = deduplicateChunks(retrievalResult.results);
    const sources = buildSources(uniqueChunks);
    const prompt = buildRagPrompt(normalizedQuestion, uniqueChunks);
    const answer = await this.llmService.generateAnswer(prompt);

    return {
      question: normalizedQuestion,
      answer,
      sources,
      hasSufficientContext: true,
    };
  }
}
