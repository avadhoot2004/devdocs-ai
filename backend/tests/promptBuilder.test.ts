import { describe, expect, it } from 'vitest';
import { buildRagPrompt } from '../src/llm/promptBuilder.js';

describe('buildRagPrompt', () => {
  it('formats multiple chunks as sequentially numbered sources with filenames and line ranges', () => {
    const prompt = buildRagPrompt('How does auth work?', [
      {
        filename: 'auth.ts',
        startLine: 15,
        endLine: 32,
        content: 'export function verifyToken(token: string) { return true; }',
      },
      {
        filename: 'middleware.ts',
        startLine: 10,
        endLine: 24,
        content: 'export function requireAuth() {}',
      },
    ]);

    expect(prompt).toContain('[Source 1]\nFilename: auth.ts\nLines: 15-32\n\nContent:\nexport function verifyToken(token: string) { return true; }');
    expect(prompt).toContain('[Source 2]\nFilename: middleware.ts\nLines: 10-24\n\nContent:\nexport function requireAuth() {}');
    expect(prompt).toContain('How does auth work?');
  });

  it('includes strict grounding, citation, and inference-separation instructions', () => {
    const prompt = buildRagPrompt('Explain chunking.', [
      {
        filename: 'chunker.ts',
        startLine: 1,
        endLine: 20,
        content: 'export function chunkText() {}',
      },
    ]);

    expect(prompt).toMatch(/ONLY the supplied context/i);
    expect(prompt).toMatch(/Do NOT invent/i);
    expect(prompt).toMatch(/sufficient context/i);
    expect(prompt).toMatch(/\[1\]/);
    expect(prompt).toMatch(/Never fabricate source numbers/i);
    expect(prompt).toMatch(/distinguish.*facts.*inferences/i);
  });

  it('trims the user question in the prompt', () => {
    const prompt = buildRagPrompt('  What port does the server use?  ', []);
    expect(prompt).toContain('=== Question ===\nWhat port does the server use?\n');
  });

  it('handles empty context cleanly while preserving grounding instructions', () => {
    const prompt = buildRagPrompt('Where is caching configured?', []);

    expect(prompt).toContain('No relevant context sources were retrieved.');
    expect(prompt).not.toContain('[Source 1]');
    expect(prompt).toMatch(/sufficient context/i);
    expect(prompt).toContain('Where is caching configured?');
  });
});
