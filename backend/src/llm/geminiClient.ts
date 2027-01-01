import { GoogleGenAI } from '@google/genai';
import { AppError } from '../utils/errors.js';
import type { GenerateContentApi, LlmClientConfig, LlmService } from './types.js';

export const DEFAULT_GEMINI_TIMEOUT_MS = 60_000;

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : 'Unknown Gemini API failure';
  return raw.replace(/key=[^&\s]+/gi, 'key=[REDACTED]').replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]');
}

export class GeminiLlmClient implements LlmService {
  private readonly apiKey?: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly injectedApi?: GenerateContentApi;
  private sdkClient?: GoogleGenAI;

  constructor(config: LlmClientConfig, injectedApi?: GenerateContentApi) {
    const model = config.model.trim();
    if (model.length === 0) {
      throw new Error('GEMINI_MODEL must not be empty');
    }

    const timeoutMs = config.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new Error('GEMINI_TIMEOUT_MS must be a positive integer');
    }

    this.apiKey = config.apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.injectedApi = injectedApi;
  }

  private getApi(): GenerateContentApi {
    if (this.injectedApi) {
      return this.injectedApi;
    }

    if (!this.apiKey) {
      throw new AppError(
        'GEMINI_API_KEY is not configured. Set it in backend/.env to generate answers.',
        500,
        'LLM_CONFIG_ERROR',
      );
    }

    if (!this.sdkClient) {
      this.sdkClient = new GoogleGenAI({ apiKey: this.apiKey });
    }

    return this.sdkClient.models;
  }

  async generateAnswer(prompt: string): Promise<string> {
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      throw new AppError('Prompt must not be empty', 400, 'EMPTY_PROMPT');
    }

    const api = this.getApi();
    const controller = new AbortController();
    let didTimeout = false;

    const timeoutHandle = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, this.timeoutMs);

    let response: { text?: string };
    try {
      response = await api.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          abortSignal: controller.signal,
        },
      });
    } catch (error) {
      if (didTimeout) {
        throw new AppError(
          'Gemini generation timed out. Please try again.',
          504,
          'LLM_TIMEOUT',
        );
      }
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        `Failed to generate answer via Gemini API: ${sanitizeErrorMessage(error)}`,
        502,
        'LLM_ERROR',
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    if (
      typeof response !== 'object' ||
      response === null ||
      typeof response.text !== 'string' ||
      response.text.trim().length === 0
    ) {
      throw new AppError(
        'Gemini API returned an empty or invalid response',
        502,
        'LLM_EMPTY_RESPONSE',
      );
    }

    return response.text.trim();
  }
}
