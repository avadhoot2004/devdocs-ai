import { describe, expect, it } from 'vitest';
import { sanitizeFilename, validateUploadedFile } from '../src/ingestion/fileValidator.js';
import { UPLOAD_LIMITS, type UploadedFileInput } from '../src/ingestion/types.js';

function makeFile(overrides: Partial<UploadedFileInput> = {}): UploadedFileInput {
  const buffer = overrides.buffer ?? Buffer.from('export const ok = true;\n', 'utf-8');
  return {
    originalName: 'example.ts',
    mimeType: 'text/plain',
    size: buffer.length,
    buffer,
    ...overrides,
  };
}

describe('sanitizeFilename', () => {
  it('strips directory traversal prefixes from POSIX and Windows paths', () => {
    expect(sanitizeFilename('../../etc/passwd.txt')).toBe('passwd.txt');
    expect(sanitizeFilename('..\\secret\\notes.md')).toBe('notes.md');
  });

  it('rejects null bytes and empty filenames', () => {
    expect(() => sanitizeFilename('bad\0name.ts')).toThrow(/null byte/i);
    expect(() => sanitizeFilename('   ')).toThrow(/Invalid filename/i);
  });
});

describe('validateUploadedFile', () => {
  it.each(['index.ts', 'app.js', 'README.md', 'notes.txt'])(
    'accepts supported file extension %s',
    (name) => {
      const result = validateUploadedFile(makeFile({ originalName: name }));
      expect(result.filename).toBe(name);
    },
  );

  it('allows browser fallback MIME types for supported extensions', () => {
    const tsFile = validateUploadedFile(
      makeFile({ originalName: 'service.ts', mimeType: 'video/mp2t' }),
    );
    const mdFile = validateUploadedFile(
      makeFile({ originalName: 'guide.md', mimeType: 'application/octet-stream' }),
    );

    expect(tsFile.extension).toBe('.ts');
    expect(mdFile.extension).toBe('.md');
  });

  it('rejects unsupported file extensions', () => {
    expect(() =>
      validateUploadedFile(makeFile({ originalName: 'script.py', mimeType: 'text/plain' })),
    ).toThrow(/Unsupported file extension/i);
    expect(() =>
      validateUploadedFile(makeFile({ originalName: 'archive.pdf', mimeType: 'application/pdf' })),
    ).toThrow(/Unsupported file extension/i);
  });

  it('rejects clearly non-text MIME types even with a supported extension', () => {
    expect(() =>
      validateUploadedFile(makeFile({ originalName: 'fake.txt', mimeType: 'image/png' })),
    ).toThrow(/Unsupported MIME type/i);
  });

  it('rejects empty files', () => {
    expect(() =>
      validateUploadedFile(makeFile({ originalName: 'empty.md', buffer: Buffer.alloc(0), size: 0 })),
    ).toThrow(/empty/i);
  });

  it('rejects files exceeding 2 MB', () => {
    const oversized = Buffer.alloc(UPLOAD_LIMITS.maxFileSizeBytes + 1, 'a');
    expect(() =>
      validateUploadedFile(
        makeFile({ originalName: 'huge.txt', buffer: oversized, size: oversized.length }),
      ),
    ).toThrow(/maximum allowed size/i);
  });
});
