import { describe, expect, it } from 'vitest';
import { extractText } from '../src/ingestion/textExtractor.js';

describe('extractText', () => {
  it('extracts UTF-8 text while preserving indentation and line breaks', () => {
    const source = 'function add(a: number, b: number) {\n  return a + b;\n}\n';
    const result = extractText(Buffer.from(source, 'utf-8'), 'math.ts');

    expect(result).toBe(source);
  });

  it('normalizes Windows CRLF line endings to LF without losing blank lines', () => {
    const windowsText = '# Title\r\n\r\nFirst paragraph.\r\nSecond line.';
    const result = extractText(Buffer.from(windowsText, 'utf-8'), 'guide.md');

    expect(result).toBe('# Title\n\nFirst paragraph.\nSecond line.');
  });

  it('rejects invalid UTF-8 byte sequences', () => {
    const invalidUtf8 = Buffer.from([0xff, 0xfe, 0x00, 0x01]);
    expect(() => extractText(invalidUtf8, 'corrupt.txt')).toThrow(/not valid UTF-8/i);
  });

  it('rejects binary content containing null bytes', () => {
    const binaryLike = Buffer.from('hello\0world\0binary', 'utf-8');
    expect(() => extractText(binaryLike, 'binary.txt')).toThrow(/binary or non-text/i);
  });

  it('rejects whitespace-only files', () => {
    expect(() => extractText(Buffer.from('   \n\t\r\n  ', 'utf-8'), 'blank.md')).toThrow(
      /no readable text/i,
    );
  });
});
