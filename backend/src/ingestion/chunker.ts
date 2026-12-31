import {
  DEFAULT_CHUNKING_OPTIONS,
  type ChunkingOptions,
  type TextChunk,
} from './types.js';

function resolveOptions(options?: ChunkingOptions): { chunkSize: number; overlap: number } {
  const chunkSize = options?.chunkSize ?? DEFAULT_CHUNKING_OPTIONS.chunkSize;
  const overlap = options?.overlap ?? DEFAULT_CHUNKING_OPTIONS.overlap;

  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new Error('chunkSize must be a positive integer');
  }

  if (!Number.isInteger(overlap) || overlap < 0) {
    throw new Error('overlap must be a non-negative integer');
  }

  if (overlap >= chunkSize) {
    throw new Error('overlap must be smaller than chunkSize');
  }

  return { chunkSize, overlap };
}

function splitLongLine(
  line: string,
  lineNumber: number,
  chunkSize: number,
  overlap: number,
  startIndex: number,
): TextChunk[] {
  const step = chunkSize - overlap; // Guaranteed >= 1 because overlap < chunkSize
  const slices: TextChunk[] = [];
  let offset = 0;

  while (offset < line.length) {
    const end = Math.min(offset + chunkSize, line.length);
    const slice = line.slice(offset, end);

    if (slice.trim().length > 0) {
      slices.push({
        chunkIndex: startIndex + slices.length,
        content: slice,
        startLine: lineNumber,
        endLine: lineNumber,
      });
    }

    if (end >= line.length) {
      break;
    }
    offset += step;
  }

  return slices;
}

export function chunkText(text: string, options?: ChunkingOptions): TextChunk[] {
  const { chunkSize, overlap } = resolveOptions(options);

  if (text.trim().length === 0) {
    return [];
  }

  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const chunks: TextChunk[] = [];
  let lineIndex = 0;

  while (lineIndex < lines.length) {
    const currentLine = lines[lineIndex] ?? '';

    // Handle a single line that exceeds chunkSize by slicing it with overlap.
    if (currentLine.length > chunkSize) {
      const longLineChunks = splitLongLine(
        currentLine,
        lineIndex + 1,
        chunkSize,
        overlap,
        chunks.length,
      );
      chunks.push(...longLineChunks);
      lineIndex += 1;
      continue;
    }

    const startLineIndex = lineIndex;
    let endLineIndex = lineIndex;
    let currentLength = currentLine.length;

    while (endLineIndex + 1 < lines.length) {
      const nextLine = lines[endLineIndex + 1] ?? '';
      // Account for the joining '\n' character.
      if (currentLength + 1 + nextLine.length > chunkSize) {
        break;
      }
      currentLength += 1 + nextLine.length;
      endLineIndex += 1;
    }

    const chunkContent = lines.slice(startLineIndex, endLineIndex + 1).join('\n');
    if (chunkContent.trim().length > 0) {
      chunks.push({
        chunkIndex: chunks.length,
        content: chunkContent,
        startLine: startLineIndex + 1,
        endLine: endLineIndex + 1,
      });
    }

    if (endLineIndex + 1 >= lines.length) {
      break;
    }

    // Walk backwards from endLineIndex to preserve trailing line overlap without stalling.
    let nextStartIndex = endLineIndex + 1;
    if (overlap > 0) {
      let overlapChars = 0;
      for (let i = endLineIndex; i > startLineIndex; i -= 1) {
        const candidateLength = (lines[i] ?? '').length + (overlapChars > 0 ? 1 : 0);
        if (overlapChars + candidateLength > overlap && overlapChars > 0) {
          break;
        }
        overlapChars += candidateLength;
        nextStartIndex = i;
        if (overlapChars >= overlap) {
          break;
        }
      }
    }

    // Guarantee strict forward progress so an infinite loop is impossible.
    lineIndex = Math.max(nextStartIndex, startLineIndex + 1);
  }

  return chunks;
}
