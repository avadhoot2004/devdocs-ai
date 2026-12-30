import { useCallback, useEffect, useState } from 'react';
import { fetchBackendHealth } from '../services/api.ts';
import type { ConnectionState } from '../types/health.ts';

export function useBackendHealth() {
  const [state, setState] = useState<ConnectionState>({ status: 'loading' });

  const checkHealth = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await fetchBackendHealth();
      setState({ status: 'connected', data });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reach the DevDocs AI backend';
      setState({ status: 'error', error: message });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return { state, checkHealth };
}
