export interface LlmClientConfig {
  apiKey?: string;
  model: string;
  timeoutMs?: number;
}

export interface LlmService {
  generateAnswer(prompt: string): Promise<string>;
}

/**
 * Minimal subset of @google/genai used by GeminiLlmClient.
 * Keeping this interface narrow allows unit testing without mocking the full SDK.
 */
export interface GenerateContentApi {
  generateContent(params: {
    model: string;
    contents: string;
    config?: {
      abortSignal?: AbortSignal;
    };
  }): Promise<{
    text?: string;
  }>;
}
