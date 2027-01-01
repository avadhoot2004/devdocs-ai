import { AppError } from '../utils/errors.js';

export interface McpToolErrorResult {
  [x: string]: unknown;
  isError: true;
  content: Array<{ type: 'text'; text: string }>;
}

/**
 * Defense-in-depth redaction for any API key patterns that might appear in error text.
 */
function sanitizeErrorText(message: string): string {
  return message
    .replace(/key=[^&\s]+/gi, 'key=[REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]');
}

export function createToolErrorResult(code: string, message: string): McpToolErrorResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: `[${code}] ${sanitizeErrorText(message)}`,
      },
    ],
  };
}

/**
 * Maps expected AppErrors to structured, user-readable MCP tool errors while
 * hiding stack traces and unexpected internal failure details.
 */
export function toToolErrorResult(error: unknown): McpToolErrorResult {
  if (error instanceof AppError) {
    return createToolErrorResult(error.code, error.message);
  }

  return createToolErrorResult(
    'INTERNAL_ERROR',
    'An unexpected internal error occurred while executing the tool.',
  );
}
