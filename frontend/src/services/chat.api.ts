import type { ChatRequest, ChatResponse } from '../types/chat.ts';
import { ApiError, requestJson } from './api.ts';

export async function askQuestion(request: ChatRequest): Promise<ChatResponse> {
  const question = request.question.trim();
  if (question.length === 0) {
    throw new ApiError('Please enter a question.', 400, 'INVALID_QUERY');
  }

  const payload: ChatRequest = { question };
  if (request.topK !== undefined) {
    payload.topK = request.topK;
  }
  if (request.minSimilarity !== undefined) {
    payload.minSimilarity = request.minSimilarity;
  }

  return requestJson<ChatResponse>('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
