import { AppError } from '../utils/errors.js';

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
const MAX_CONTROL_CHAR_RATIO = 0.05;

function looksBinary(text: string): boolean {
  if (text.includes('\0')) {
    return true;
  }

  let controlCharCount = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    // Flag ASCII control chars except tab (9), LF (10), and CR (13).
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) {
      controlCharCount += 1;
    }
  }

  return text.length > 0 && controlCharCount / text.length > MAX_CONTROL_CHAR_RATIO;
}

export function extractText(buffer: Buffer, filename: string): string {
  if (buffer.length === 0) {
    throw new AppError(`File "${filename}" is empty`, 400, 'EMPTY_FILE');
  }

  let decoded: string;
  try {
    decoded = utf8Decoder.decode(buffer);
  } catch {
    throw new AppError(
      `File "${filename}" is not valid UTF-8 text`,
      400,
      'INVALID_FILE_CONTENT',
    );
  }

  if (looksBinary(decoded)) {
    throw new AppError(
      `File "${filename}" appears to contain binary or non-text content`,
      400,
      'INVALID_FILE_CONTENT',
    );
  }

  // Normalize CRLF / CR to LF while preserving blank lines, indentation, and formatting.
  const normalized = decoded.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (normalized.trim().length === 0) {
    throw new AppError(`File "${filename}" contains no readable text`, 400, 'EMPTY_FILE');
  }

  return normalized;
}
