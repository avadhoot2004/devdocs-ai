import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChatMessageItem } from '../components/chat/ChatMessageItem.tsx';
import { SourcesPanel } from '../components/chat/SourcesPanel.tsx';
import type { RagSource } from '../types/chat.ts';

const sampleSources: RagSource[] = [
  { sourceId: 1, filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 21 },
  { sourceId: 2, filename: 'app.ts', chunkIndex: 1, startLine: 25, endLine: 55 },
];

describe('ChatMessageItem', () => {
  it('renders user messages with clear label', () => {
    render(
      <ChatMessageItem
        message={{ id: 'u1', role: 'user', content: 'Where is createApp called?' }}
        isActiveSources={false}
        selectedSourceId={null}
        onSelectCitation={vi.fn()}
        onInspectSources={vi.fn()}
      />,
    );

    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Where is createApp called?')).toBeInTheDocument();
  });

  it('converts valid citations into clickable buttons and leaves unmatched citations as plain text', () => {
    const onSelectCitation = vi.fn();

    render(
      <ChatMessageItem
        message={{
          id: 'a1',
          role: 'assistant',
          content: 'startServer calls createApp [1] and ignores [9].',
          sources: [sampleSources[0]!],
          hasSufficientContext: true,
        }}
        isActiveSources={true}
        selectedSourceId={null}
        onSelectCitation={onSelectCitation}
        onInspectSources={vi.fn()}
      />,
    );

    const validCitation = screen.getByRole('button', { name: 'View source 1: server.ts' });
    fireEvent.click(validCitation);
    expect(onSelectCitation).toHaveBeenCalledWith('a1', 1);

    expect(screen.queryByRole('button', { name: /source 9/i })).not.toBeInTheDocument();
    expect(screen.getByText('[9]')).toBeInTheDocument();
  });
});

describe('SourcesPanel', () => {
  it('renders prompt before a message is selected and empty state when no sources exist', () => {
    const { rerender } = render(
      <SourcesPanel
        sources={[]}
        hasSelectedMessage={false}
        selectedSourceId={null}
        onSelectSource={vi.fn()}
      />,
    );

    expect(
      screen.getByText('Ask a question or click a citation marker to inspect source references.'),
    ).toBeInTheDocument();

    rerender(
      <SourcesPanel
        sources={[]}
        hasSelectedMessage={true}
        selectedSourceId={null}
        onSelectSource={vi.fn()}
      />,
    );

    expect(
      screen.getByText('No source references were returned for this answer.'),
    ).toBeInTheDocument();
  });

  it('renders multiple sources with metadata and supports selection', () => {
    const onSelectSource = vi.fn();

    render(
      <SourcesPanel
        sources={sampleSources}
        hasSelectedMessage={true}
        selectedSourceId={2}
        onSelectSource={onSelectSource}
      />,
    );

    expect(screen.getByText('Source 1')).toBeInTheDocument();
    expect(screen.getByText('server.ts')).toBeInTheDocument();
    expect(screen.getByText('Lines 1–21')).toBeInTheDocument();
    expect(screen.getByText('Chunk 0')).toBeInTheDocument();

    expect(screen.getByText('Source 2')).toBeInTheDocument();
    expect(screen.getByText('app.ts')).toBeInTheDocument();
    expect(screen.getByText('Lines 25–55')).toBeInTheDocument();
    expect(screen.getByText('Chunk 1')).toBeInTheDocument();

    const firstSourceButton = screen.getByRole('button', { name: /Source 1/ });
    const secondSourceButton = screen.getByRole('button', { name: /Source 2/ });
    expect(secondSourceButton).toHaveAttribute('aria-pressed', 'true');
    expect(firstSourceButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(firstSourceButton);
    expect(onSelectSource).toHaveBeenCalledWith(1);
  });
});
