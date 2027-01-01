import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiLlmClient } from '../src/llm/geminiClient.js';
import type { GenerateContentApi } from '../src/llm/types.js';
import { AppError } from '../src/utils/errors.js';

describe('GeminiLlmClient', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('generates and trims text answer while forwarding prompt, model, and abortSignal', async () => {
    const generateContent = vi.fn<GenerateContentApi['generateContent']>().mockResolvedValue({
      text: '  Use parseEnv() in backend/src/config/env.ts.  ',
    });

    const client = new GeminiLlmClient({ model: 'gemini-3.8-flash' }, { generateContent });
    const answer = await client.generateAnswer('How is env validation implemented?');

    expect(generateContent).toHaveBeenCalledWith({
      model: 'gemini-3.8-flash',
      contents: 'How is env validation implemented?',
      config: {
        abortSignal: expect.any(AbortSignal),
      },
    });
    expect(answer).toBe('Use parseEnv() in backend/src/config/env.ts.');
  });

  it('forwards custom model identifiers', async () => {
    const generateContent = vi.fn<GenerateContentApi['generateContent']>().mockResolvedValue({
      text: 'ok',
    });

    const client = new GeminiLlmClient({ model: 'gemini-3.5-flash' }, { generateContent });
    await client.generateAnswer('test prompt');

    expect(generateContent).toHaveBeenCalledWith({
      model: 'gemini-3.5-flash',
      contents: 'test prompt',
      config: {
        abortSignal: expect.any(AbortSignal),
      },
    });
  });

  it('clears timeout timer after successful generation before timeout', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const generateContent = vi.fn<GenerateContentApi['generateContent']>().mockResolvedValue({
      text: 'fast answer',
    });

    const client = new GeminiLlmClient(
      { model: 'gemini-3.8-flash', timeoutMs: 5000 },
      { generateContent },
    );

    await expect(client.generateAnswer('quick prompt')).resolves.toBe('fast answer');
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
  });

  it('clears timeout timer after failed generation', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const generateContent = vi
      .fn<GenerateContentApi['generateContent']>()
      .mockRejectedValue(new Error('upstream error'));

    const client = new GeminiLlmClient(
      { model: 'gemini-3.8-flash', timeoutMs: 5000 },
      { generateContent },
    );

    await expect(client.generateAnswer('prompt')).rejects.toMatchObject({
      statusCode: 502,
      code: 'LLM_ERROR',
    });
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
  });

  it('aborts and throws 504 LLM_TIMEOUT when generation exceeds timeoutMs', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    const generateContent = vi.fn<GenerateContentApi['generateContent']>(
      ({ config }) =>
        new Promise((_resolve, reject) => {
          config?.abortSignal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );

    const client = new GeminiLlmClient(
      { model: 'gemini-3.8-flash', timeoutMs: 250 },
      { generateContent },
    );

    const pending = client.generateAnswer('slow prompt');
    const assertion = expect(pending).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof AppError &&
        error.statusCode === 504 &&
        error.code === 'LLM_TIMEOUT' &&
        error.message === 'Gemini generation timed out. Please try again.'
      );
    });

    await vi.advanceTimersByTimeAsync(250);
    await assertion;
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects non-positive or non-integer timeoutMs in constructor', () => {
    expect(() => new GeminiLlmClient({ model: 'gemini-3.8-flash', timeoutMs: 0 })).toThrow(
      /GEMINI_TIMEOUT_MS must be a positive integer/i,
    );
    expect(() => new GeminiLlmClient({ model: 'gemini-3.8-flash', timeoutMs: -50 })).toThrow(
      /GEMINI_TIMEOUT_MS must be a positive integer/i,
    );
    expect(() => new GeminiLlmClient({ model: 'gemini-3.8-flash', timeoutMs: 100.5 })).toThrow(
      /GEMINI_TIMEOUT_MS must be a positive integer/i,
    );
  });

  it('rejects empty prompts without calling Gemini API', async () => {
    const generateContent = vi.fn<GenerateContentApi['generateContent']>();
    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('')).rejects.toThrow(/Prompt must not be empty/i);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('rejects whitespace-only prompts without calling Gemini API', async () => {
    const generateContent = vi.fn<GenerateContentApi['generateContent']>();
    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('   \n\t  ')).rejects.toThrow(/Prompt must not be empty/i);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('throws a configuration error when GEMINI_API_KEY is missing', async () => {
    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' });

    await expect(client.generateAnswer('hello')).rejects.toThrow(/GEMINI_API_KEY is not configured/i);
  });

  it('wraps Gemini API failures in an AppError', async () => {
    const generateContent = vi
      .fn<GenerateContentApi['generateContent']>()
      .mockRejectedValue(new Error('quota exceeded'));

    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('hello')).rejects.toThrow(
      /Failed to generate answer via Gemini API: quota exceeded/i,
    );
  });

  it('redacts accidental API keys from upstream error messages', async () => {
    const generateContent = vi
      .fn<GenerateContentApi['generateContent']>()
      .mockRejectedValue(new Error('Request failed for key=AIzaFakeSecretKey98765'));

    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('hello')).rejects.toThrow(/key=\[REDACTED\]/);
  });

  it('rejects empty or whitespace-only text responses from Gemini API', async () => {
    const generateContent = vi
      .fn<GenerateContentApi['generateContent']>()
      .mockResolvedValueOnce({ text: '' })
      .mockResolvedValueOnce({ text: '   \n  ' });

    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('hello')).rejects.toThrow(/empty or invalid response/i);
    await expect(client.generateAnswer('hello')).rejects.toThrow(/empty or invalid response/i);
  });

  it('rejects unexpected or missing response payloads from Gemini API', async () => {
    const generateContent = vi
      .fn<GenerateContentApi['generateContent']>()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce(undefined as unknown as { text?: string });

    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });

    await expect(client.generateAnswer('hello')).rejects.toThrow(/empty or invalid response/i);
    await expect(client.generateAnswer('hello')).rejects.toThrow(/empty or invalid response/i);
  });
});
