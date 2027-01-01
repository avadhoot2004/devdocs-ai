import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { VectorRepository } from '../../vectorstore/types.js';
import { toToolErrorResult } from '../errors.js';

export const listDocumentsInputSchema = z.object({});

const documentSummarySchema = z.object({
  documentId: z.string(),
  filename: z.string(),
  chunkCount: z.number().int().min(1),
});

export const listDocumentsOutputSchema = z.object({
  count: z.number().int().min(0),
  documents: z.array(documentSummarySchema),
});

export function registerListDocumentsTool(
  server: McpServer,
  vectorRepository: Pick<VectorRepository, 'listDocuments'>,
): void {
  server.registerTool(
    'list_documents',
    {
      title: 'List Documents',
      description:
        'List all documents currently stored in DevDocs AI (ChromaDB) with their document ID, filename, and chunk count.',
      inputSchema: listDocumentsInputSchema,
      outputSchema: listDocumentsOutputSchema,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const documents = await vectorRepository.listDocuments();
        const output = {
          count: documents.length,
          documents: documents.map((doc) => ({
            documentId: doc.documentId,
            filename: doc.filename,
            chunkCount: doc.chunkCount,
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
