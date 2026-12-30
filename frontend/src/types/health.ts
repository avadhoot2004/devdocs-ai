export interface HealthResponse {
  status: 'ok';
  message: string;
}

export type ConnectionState =
  | { status: 'loading' }
  | { status: 'connected'; data: HealthResponse }
  | { status: 'error'; error: string };
