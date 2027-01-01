export interface RagSource {
  sourceId: number;
  filename: string;
  chunkIndex: number;
  startLine: number;
  endLine: number;
}

export interface ChatRequest {
  question: string;
  topK?: number;
  minSimilarity?: number;
}

export interface ChatResponse {
  question: string;
  answer: string;
  sources: RagSource[];
  hasSufficientContext: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: RagSource[];
  hasSufficientContext?: boolean;
  error?: string;
}
