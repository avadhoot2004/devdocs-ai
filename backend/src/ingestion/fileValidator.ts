import path from 'node:path';
import { AppError } from '../utils/errors.js';
import {
  SUPPORTED_EXTENSIONS,
  UPLOAD_LIMITS,
  type SupportedExtension,
  type UploadedFileInput,
  type ValidatedFile,
} from './types.js';

const ALLOWED_NON_TEXT_MIMES = new Set([
  'application/octet-stream', // Common browser fallback for .ts / .md
  'application/javascript',
  'application/x-javascript',
  'application/ecmascript',
  'application/typescript',
  'application/x-typescript',
  'video/mp2t', // Some OS/browsers map .ts (TypeScript) to MPEG-TS MIME type
]);

export function sanitizeFilename(rawName: string): string {
  if (rawName.includes('\0')) {
    throw new AppError('Invalid filename: contains null byte', 400, 'INVALID_FILENAME');
  }

  // Normalize Windows and POSIX separators before stripping directory path to prevent traversal.
  const base = path.posix.basename(rawName.replace(/\\/g, '/')).trim();

  if (base.length === 0 || base === '.' || base === '..') {
    throw new AppError('Invalid filename', 400, 'INVALID_FILENAME');
  }

  return base;
}

function isSupportedExtension(ext: string): ext is SupportedExtension {
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}

function isAllowedMimeType(mimeType: string): boolean {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized === '' || normalized.startsWith('text/')) {
    return true;
  }
  return ALLOWED_NON_TEXT_MIMES.has(normalized);
}

export function validateUploadedFile(file: UploadedFileInput): ValidatedFile {
  const filename = sanitizeFilename(file.originalName);
  const extension = path.extname(filename).toLowerCase();

  if (!isSupportedExtension(extension)) {
    throw new AppError(
      `Unsupported file extension "${extension || '(none)'}" for "${filename}". Supported extensions: ${SUPPORTED_EXTENSIONS.join(', ')}`,
      400,
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  if (!isAllowedMimeType(file.mimeType)) {
    throw new AppError(
      `Unsupported MIME type "${file.mimeType}" for "${filename}"`,
      400,
      'UNSUPPORTED_MIME_TYPE',
    );
  }

  const actualSize = file.buffer.length;

  if (actualSize === 0 || file.size === 0) {
    throw new AppError(`File "${filename}" is empty`, 400, 'EMPTY_FILE');
  }

  if (actualSize > UPLOAD_LIMITS.maxFileSizeBytes || file.size > UPLOAD_LIMITS.maxFileSizeBytes) {
    throw new AppError(
      `File "${filename}" exceeds the maximum allowed size of ${UPLOAD_LIMITS.maxFileSizeBytes} bytes (2 MB)`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  return {
    filename,
    extension,
    mimeType: file.mimeType,
    size: actualSize,
    buffer: file.buffer,
  };
}
