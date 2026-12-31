import { describe, expect, it, vi } from 'vitest';
import { GeminiLlmClient } from '../src/llm/geminiClient.js';
import type { GenerateContentApi } from '../src/llm/types.js';

describe('GeminiLlmClient', () => {
  it('generates and trims text answer while forwarding prompt and configured model', async () => {
    const generateContent = vi.fn<GenerateContentApi['generateContent']>().mockResolvedValue({
      text: '  Use parseEnv() in backend/src/config/env.ts.  ',
    });

    const client = new GeminiLlmClient({ model: 'gemini-2.5-flash' }, { generateContent });
    const answer = await client.generateAnswer('How is env validation implemented?');

    expect(generateContent).toHaveBeenCalledWith({
      model: 'gemini-2.5-flash',
      contents: 'How is env validation implemented?',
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
    });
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
