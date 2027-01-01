import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../services/api.ts';
import { askQuestion } from '../services/chat.api.ts';
import type { ChatMessage, RagSource } from '../types/chat.ts';

function createMessageId(prefix: 'user' | 'assistant'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Unable to get an answer right now. Please try again.';
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<number | null>(null);
  const inFlightRef = useRef(false);

  const sendQuestion = useCallback(async (rawQuestion: string): Promise<boolean> => {
    const question = rawQuestion.trim();
    if (question.length === 0) {
      setError('Please enter a question.');
      return false;
    }

    if (inFlightRef.current) {
      return false;
    }

    inFlightRef.current = true;
    setIsLoading(true);
    setError(null);

    const userMessage: ChatMessage = {
      id: createMessageId('user'),
      role: 'user',
      content: question,
    };
    setMessages((prev) => [...prev, userMessage]);

    try {
      const response = await askQuestion({ question });
      const assistantMessage: ChatMessage = {
        id: createMessageId('assistant'),
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
        hasSufficientContext: response.hasSufficientContext,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setSelectedMessageId(assistantMessage.id);
      setSelectedSourceId(null);
      return true;
    } catch (err) {
      setError(getSafeErrorMessage(err));
      return false;
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }, []);

  const selectCitation = useCallback((messageId: string, sourceId: number) => {
    setSelectedMessageId(messageId);
    setSelectedSourceId(sourceId);
  }, []);

  const selectMessageSources = useCallback((messageId: string) => {
    setSelectedMessageId(messageId);
    setSelectedSourceId(null);
  }, []);

  const selectSource = useCallback((sourceId: number | null) => {
    setSelectedSourceId(sourceId);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const activeMessage =
    messages.find((msg) => msg.role === 'assistant' && msg.id === selectedMessageId) ?? null;
  const activeSources: RagSource[] = activeMessage?.sources ?? [];

  return {
    messages,
    isLoading,
    error,
    selectedMessageId,
    selectedSourceId,
    activeMessage,
    activeSources,
    sendQuestion,
    selectCitation,
    selectMessageSources,
    selectSource,
    clearError,
  };
}
