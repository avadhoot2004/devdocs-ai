import type { HealthResponse } from '../types/health.ts';

const DEFAULT_API_BASE_URL = 'http://localhost:3001';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  return (configured && configured.trim().length > 0 ? configured : DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    '',
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const fallbackMessage = `Request failed with HTTP ${response.status}`;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return new ApiError(fallbackMessage, response.status, 'HTTP_ERROR');
  }

  if (
    isRecord(payload) &&
    payload.status === 'error' &&
    typeof payload.message === 'string' &&
    payload.message.trim().length > 0
  ) {
    const code = typeof payload.code === 'string' && payload.code.trim().length > 0
      ? payload.code
      : 'API_ERROR';
    return new ApiError(payload.message, response.status, code);
  }

  return new ApiError(fallbackMessage, response.status, 'HTTP_ERROR');
}

export async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim().length > 0
        ? error.message
        : 'Unable to reach the DevDocs AI backend';
    throw new ApiError(message, 0, 'NETWORK_ERROR');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('Backend returned an invalid JSON response', response.status, 'INVALID_JSON');
  }
}

export async function fetchBackendHealth(): Promise<HealthResponse> {
  const url = `${getApiBaseUrl()}/api/health`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Backend responded with HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();

  if (
    !isRecord(payload) ||
    !('status' in payload) ||
    !('message' in payload) ||
    payload.status !== 'ok' ||
    typeof payload.message !== 'string'
  ) {
    throw new Error('Backend returned an unexpected health payload');
  }

  return {
    status: 'ok',
    message: payload.message,
  };
}
