import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { VectorRepository } from '../../vectorstore/types.js';
import { createToolErrorResult, toToolErrorResult } from '../errors.js';

export const getDocumentChunksInputSchema = z.object({
  documentId: z
    .string()
    .trim()
    .min(1, 'documentId must not be empty')
    .describe('Unique identifier of the uploaded document whose chunks should be retrieved.'),
});

const storedChunkSchema = z.object({
  chunkId: z.string(),
  documentId: z.string(),
  filename: z.string(),
  chunkIndex: z.number().int(),
  startLine: z.number().int(),
  endLine: z.number().int(),
  content: z.string(),
});

export const getDocumentChunksOutputSchema = z.object({
  documentId: z.string(),
  chunkCount: z.number().int().min(0),
  chunks: z.array(storedChunkSchema),
});

export function registerGetDocumentChunksTool(
  server: McpServer,
  vectorRepository: Pick<VectorRepository, 'getChunksByDocumentId'>,
): void {
  server.registerTool(
    'get_document_chunks',
    {
      title: 'Get Document Chunks',
      description:
        'Retrieve all stored text chunks belonging to a specific uploaded document ID, ordered by chunk index.',
      inputSchema: getDocumentChunksInputSchema,
      outputSchema: getDocumentChunksOutputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ documentId }) => {
      try {
        const chunks = await vectorRepository.getChunksByDocumentId(documentId);

        if (chunks.length === 0) {
          return createToolErrorResult(
            'DOCUMENT_NOT_FOUND',
            `No stored chunks found for document "${documentId}".`,
          );
        }

        const output = {
          documentId,
          chunkCount: chunks.length,
          chunks: chunks.map((chunk) => ({
            chunkId: chunk.chunkId,
            documentId: chunk.documentId,
            filename: chunk.filename,
            chunkIndex: chunk.chunkIndex,
            startLine: chunk.startLine,
            endLine: chunk.endLine,
            content: chunk.content,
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
