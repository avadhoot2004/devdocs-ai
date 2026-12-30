import type { HealthResponse } from '../types/health.ts';

const DEFAULT_API_BASE_URL = 'http://localhost:3001';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  return (configured && configured.trim().length > 0 ? configured : DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    '',
  );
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
    typeof payload !== 'object' ||
    payload === null ||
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
