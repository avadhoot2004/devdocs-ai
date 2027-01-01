import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import {
  MAX_TOP_K,
  MIN_TOP_K,
  type RetrievalOptions,
  type RetrievalService,
} from '../../retrieval/types.js';
import { toToolErrorResult } from '../errors.js';

export const searchDocumentsInputSchema = z.object({
  query: z.string().trim().min(1, 'query must not be empty').describe('Semantic search query.'),
  topK: z
    .number()
    .int()
    .min(MIN_TOP_K)
    .max(MAX_TOP_K)
    .optional()
    .describe(`Maximum number of matching chunks to return (${MIN_TOP_K}-${MAX_TOP_K}).`),
  minSimilarity: z
    .number()
    .finite()
    .min(-1)
    .max(1)
    .optional()
    .describe('Optional minimum cosine similarity threshold between -1 and 1.'),
  taskType: z
    .enum(['RETRIEVAL_QUERY', 'CODE_RETRIEVAL_QUERY'])
    .optional()
    .describe('Embedding task type for the query.'),
});

const similarChunkSchema = z.object({
  chunkId: z.string(),
  documentId: z.string(),
  filename: z.string(),
  chunkIndex: z.number().int(),
  startLine: z.number().int(),
  endLine: z.number().int(),
  content: z.string(),
  distance: z.number(),
  similarity: z.number(),
});

export const searchDocumentsOutputSchema = z.object({
  query: z.string(),
  totalFound: z.number().int().min(0),
  results: z.array(similarChunkSchema),
});

export function registerSearchDocumentsTool(
  server: McpServer,
  retrievalService: Pick<RetrievalService, 'retrieve'>,
): void {
  server.registerTool(
    'search_documents',
    {
      title: 'Search Documents',
      description:
        'Semantically search uploaded DevDocs AI documents and source code. Returns matching chunks, metadata, line ranges, and similarity scores.',
      inputSchema: searchDocumentsInputSchema,
      outputSchema: searchDocumentsOutputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ query, topK, minSimilarity, taskType }) => {
      try {
        const options: RetrievalOptions = {};
        if (topK !== undefined) {
          options.topK = topK;
        }
        if (minSimilarity !== undefined) {
          options.minSimilarity = minSimilarity;
        }
        if (taskType !== undefined) {
          options.taskType = taskType;
        }

        const result = await retrievalService.retrieve(
          query,
          Object.keys(options).length > 0 ? options : undefined,
        );

        const output = {
          query: result.query,
          totalFound: result.totalFound,
          results: result.results.map((chunk) => ({
            chunkId: chunk.chunkId,
            documentId: chunk.documentId,
            filename: chunk.filename,
            chunkIndex: chunk.chunkIndex,
            startLine: chunk.startLine,
            endLine: chunk.endLine,
            content: chunk.content,
            distance: chunk.distance,
            similarity: chunk.similarity,
          })),
        };

        return {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          structuredContent: output,
        };
      } catch (error) {
        return toToolErrorResult(error);
      }
    },
  );
}
