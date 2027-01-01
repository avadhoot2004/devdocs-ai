import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { MAX_TOP_K, MIN_TOP_K, type RetrievalOptions } from '../../retrieval/types.js';
import type { RagService } from '../../services/rag.service.js';
import { toToolErrorResult } from '../errors.js';

export const askDocumentsInputSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'question must not be empty')
    .describe('Developer question to answer using uploaded documents.'),
  topK: z
    .number()
    .int()
    .min(MIN_TOP_K)
    .max(MAX_TOP_K)
    .optional()
    .describe(`Maximum number of retrieved context chunks (${MIN_TOP_K}-${MAX_TOP_K}).`),
  minSimilarity: z
    .number()
    .finite()
    .min(-1)
    .max(1)
    .optional()
    .describe('Optional minimum cosine similarity threshold between -1 and 1.'),
});

const ragSourceSchema = z.object({
  sourceId: z.number().int(),
  filename: z.string(),
  chunkIndex: z.number().int(),
  startLine: z.number().int(),
  endLine: z.number().int(),
});

export const askDocumentsOutputSchema = z.object({
  question: z.string(),
  answer: z.string(),
  hasSufficientContext: z.boolean(),
  sources: z.array(ragSourceSchema),
});

export function registerAskDocumentsTool(
  server: McpServer,
  ragService: Pick<RagService, 'answerQuestion'>,
): void {
  server.registerTool(
    'ask_documents',
    {
      title: 'Ask Documents',
      description:
        'Answer a developer question using DevDocs AI RAG over uploaded documents. Returns a grounded answer with source references.',
      inputSchema: askDocumentsInputSchema,
      outputSchema: askDocumentsOutputSchema,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ question, topK, minSimilarity }) => {
      try {
        const options: RetrievalOptions = {};
        if (topK !== undefined) {
          options.topK = topK;
        }
        if (minSimilarity !== undefined) {
          options.minSimilarity = minSimilarity;
        }

        const response = await ragService.answerQuestion(
          question,
          Object.keys(options).length > 0 ? options : undefined,
        );

        const output = {
          question: response.question,
          answer: response.answer,
          hasSufficientContext: response.hasSufficientContext,
          sources: response.sources.map((source) => ({
            sourceId: source.sourceId,
            filename: source.filename,
            chunkIndex: source.chunkIndex,
            startLine: source.startLine,
            endLine: source.endLine,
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
