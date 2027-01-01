import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useChat } from '../hooks/useChat.ts';
import { ApiError } from '../services/api.ts';
import * as chatApi from '../services/chat.api.ts';

vi.mock('../services/chat.api.ts', () => ({
  askQuestion: vi.fn(),
}));

describe('useChat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts with an empty conversation and idle state', () => {
    const { result } = renderHook(() => useChat());

    expect(result.current.messages).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.activeMessage).toBeNull();
    expect(result.current.activeSources).toEqual([]);
  });

  it('adds user and assistant messages with source metadata on success', async () => {
    vi.mocked(chatApi.askQuestion).mockResolvedValueOnce({
      question: 'How does startup work?',
      answer: 'It calls startServer() [1].',
      sources: [
        { sourceId: 1, filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 21 },
      ],
      hasSufficientContext: true,
    });

    const { result } = renderHook(() => useChat());

    let ok = false;
    await act(async () => {
      ok = await result.current.sendQuestion('  How does startup work?  ');
    });

    expect(ok).toBe(true);
    expect(chatApi.askQuestion).toHaveBeenCalledWith({ question: 'How does startup work?' });
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[0]).toMatchObject({
      role: 'user',
      content: 'How does startup work?',
    });
    expect(result.current.messages[1]).toMatchObject({
      role: 'assistant',
      content: 'It calls startServer() [1].',
      hasSufficientContext: true,
    });
    expect(result.current.activeSources).toEqual([
      { sourceId: 1, filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 21 },
    ]);
    expect(result.current.isLoading).toBe(false);
  });

  it('handles API errors without adding a fake assistant message', async () => {
    vi.mocked(chatApi.askQuestion).mockRejectedValueOnce(
      new ApiError('Gemini API unavailable', 502, 'LLM_ERROR'),
    );

    const { result } = renderHook(() => useChat());

    let ok = true;
    await act(async () => {
      ok = await result.current.sendQuestion('Explain chunking');
    });

    expect(ok).toBe(false);
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.role).toBe('user');
    expect(result.current.error).toBe('Gemini API unavailable');
    expect(result.current.isLoading).toBe(false);
  });

  it('prevents duplicate submissions while a request is in flight', async () => {
    let resolveRequest!: (value: Awaited<ReturnType<typeof chatApi.askQuestion>>) => void;
    vi.mocked(chatApi.askQuestion).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const { result } = renderHook(() => useChat());

    let firstPromise!: Promise<boolean>;
    let secondResult = true;

    await act(async () => {
      firstPromise = result.current.sendQuestion('First question');
      secondResult = await result.current.sendQuestion('Duplicate question');
    });

    expect(secondResult).toBe(false);
    expect(chatApi.askQuestion).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRequest({
        question: 'First question',
        answer: 'Done.',
        sources: [],
        hasSufficientContext: false,
      });
      await firstPromise;
    });

    expect(result.current.messages).toHaveLength(2);
    expect(result.current.isLoading).toBe(false);
  });

  it('rejects empty or whitespace-only questions without calling the API', async () => {
    const { result } = renderHook(() => useChat());

    let ok = true;
    await act(async () => {
      ok = await result.current.sendQuestion('   \n  ');
    });

    expect(ok).toBe(false);
    expect(result.current.error).toBe('Please enter a question.');
    expect(result.current.messages).toEqual([]);
    expect(chatApi.askQuestion).not.toHaveBeenCalled();
  });
});
