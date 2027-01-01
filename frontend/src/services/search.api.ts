import type { SearchRequest, SearchResponse } from '../types/search.ts';
import { ApiError, requestJson } from './api.ts';

export async function searchDocuments(request: SearchRequest): Promise<SearchResponse> {
  const query = request.query.trim();
  if (query.length === 0) {
    throw new ApiError('Please enter a search query.', 400, 'INVALID_QUERY');
  }

  const payload: SearchRequest = { query };
  if (request.topK !== undefined) {
    payload.topK = request.topK;
  }
  if (request.minSimilarity !== undefined) {
    payload.minSimilarity = request.minSimilarity;
  }
  if (request.taskType !== undefined) {
    payload.taskType = request.taskType;
  }

  return requestJson<SearchResponse>('/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
