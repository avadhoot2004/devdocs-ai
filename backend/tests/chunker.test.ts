import { describe, expect, it } from 'vitest';
import { chunkText } from '../src/ingestion/chunker.js';

describe('chunkText', () => {
  it('returns an empty array for empty or whitespace-only input', () => {
    expect(chunkText('')).toEqual([]);
    expect(chunkText('   \n\t\n  ')).toEqual([]);
  });

  it('keeps a small document in a single chunk with accurate line numbers', () => {
    const doc = 'line 1\nline 2\nline 3';
    const chunks = chunkText(doc, { chunkSize: 1200, overlap: 200 });

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({
      chunkIndex: 0,
      content: doc,
      startLine: 1,
      endLine: 3,
    });
  });

  it('splits large documents into overlapping chunks with sequential indexes and accurate line numbers', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `Line ${String(i + 1).padStart(2, '0')}: sample content for chunking test.`);
    const doc = lines.join('\n');

    const chunks = chunkText(doc, { chunkSize: 220, overlap: 80 });

    expect(chunks.length).toBeGreaterThan(2);

    chunks.forEach((chunk, index) => {
      expect(chunk.chunkIndex).toBe(index);
      expect(chunk.content.trim().length).toBeGreaterThan(0);
      expect(chunk.startLine).toBeGreaterThanOrEqual(1);
      expect(chunk.endLine).toBeGreaterThanOrEqual(chunk.startLine);

      // Verify exact line correspondence with the original document.
      const expectedSlice = lines.slice(chunk.startLine - 1, chunk.endLine).join('\n');
      expect(chunk.content).toBe(expectedSlice);
    });

    // Verify overlap exists between consecutive chunks.
    for (let i = 1; i < chunks.length; i += 1) {
      const prev = chunks[i - 1]!;
      const curr = chunks[i]!;
      expect(curr.startLine).toBeLessThanOrEqual(prev.endLine);
    }
  });

  it('splits unusually long single lines safely without infinite loops', () => {
    const longLine = 'A'.repeat(350);
    const chunks = chunkText(longLine, { chunkSize: 100, overlap: 25 });

    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(chunk.startLine).toBe(1);
      expect(chunk.endLine).toBe(1);
      expect(chunk.content.length).toBeLessThanOrEqual(100);
    }
  });

  it('rejects invalid chunking configuration that could cause infinite loops', () => {
    expect(() => chunkText('hello', { chunkSize: 0, overlap: 0 })).toThrow(/positive integer/i);
    expect(() => chunkText('hello', { chunkSize: 100, overlap: 100 })).toThrow(
      /smaller than chunkSize/i,
    );
    expect(() => chunkText('hello', { chunkSize: 100, overlap: -1 })).toThrow(
      /non-negative integer/i,
    );
  });
});
