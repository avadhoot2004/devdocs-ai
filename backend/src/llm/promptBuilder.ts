import type { SimilarChunkRecord } from '../vectorstore/types.js';

export type PromptContextChunk = Pick<
  SimilarChunkRecord,
  'filename' | 'startLine' | 'endLine' | 'content'
>;

const SYSTEM_INSTRUCTIONS = [
  'You are DevDocs AI, a developer documentation and source-code assistant.',
  'Follow these rules strictly:',
  '1. Answer using ONLY the supplied context sources below.',
  '2. Do NOT invent implementation details, APIs, or behavior not supported by the context.',
  '3. If the context does not contain enough information to answer the question, explicitly state that the provided documents do not have sufficient context.',
  '4. Cite supporting sources inline using numbered citations such as [1] or [2] that match the source numbers below.',
  '5. Never fabricate source numbers, filenames, or line numbers.',
  '6. Clearly distinguish directly stated facts from reasonable inferences.',
  '7. Keep your answer concise and directly relevant to the question.',
].join('\n');

function formatContextBlock(chunks: PromptContextChunk[]): string {
  if (chunks.length === 0) {
    return 'No relevant context sources were retrieved.';
  }

  return chunks
    .map((chunk, index) => {
      const sourceNumber = index + 1;
      return [
        `[Source ${sourceNumber}]`,
        `Filename: ${chunk.filename}`,
        `Lines: ${chunk.startLine}-${chunk.endLine}`,
        '',
        'Content:',
        chunk.content,
      ].join('\n');
    })
    .join('\n\n');
}

export function buildRagPrompt(question: string, chunks: PromptContextChunk[]): string {
  const contextBlock = formatContextBlock(chunks);

  return [
    SYSTEM_INSTRUCTIONS,
    '',
    '=== Context ===',
    contextBlock,
    '',
    '=== Question ===',
    question.trim(),
    '',
    '=== Answer ===',
  ].join('\n');
}
