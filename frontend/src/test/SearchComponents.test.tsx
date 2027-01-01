import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SearchFilters } from '../components/search/SearchFilters.tsx';
import { SearchInput } from '../components/search/SearchInput.tsx';
import { SearchResultCard } from '../components/search/SearchResultCard.tsx';

describe('SearchInput', () => {
  it('supports text entry, submission, and disables empty or loading states', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();

    const { rerender } = render(
      <SearchInput value="" isLoading={false} onChange={onChange} onSubmit={onSubmit} />,
    );

    const input = screen.getByLabelText('Search indexed documents');
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();

    fireEvent.change(input, { target: { value: 'middleware' } });
    expect(onChange).toHaveBeenCalledWith('middleware');

    rerender(
      <SearchInput value="middleware" isLoading={false} onChange={onChange} onSubmit={onSubmit} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <SearchInput value="middleware" isLoading={true} onChange={onChange} onSubmit={onSubmit} />,
    );
    expect(input).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Searching...' })).toBeDisabled();
  });
});

describe('SearchFilters', () => {
  it('updates topK, taskType, and optional minSimilarity', () => {
    const onChange = vi.fn();

    render(
      <SearchFilters
        filters={{ topK: 5, taskType: 'RETRIEVAL_QUERY', minSimilarity: '' }}
        disabled={false}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('Top-K Results'), { target: { value: '12' } });
    expect(onChange).toHaveBeenLastCalledWith({
      topK: 12,
      taskType: 'RETRIEVAL_QUERY',
      minSimilarity: '',
    });

    fireEvent.change(screen.getByLabelText('Task Type'), {
      target: { value: 'CODE_RETRIEVAL_QUERY' },
    });
    expect(onChange).toHaveBeenLastCalledWith({
      topK: 5,
      taskType: 'CODE_RETRIEVAL_QUERY',
      minSimilarity: '',
    });

    fireEvent.change(screen.getByLabelText('Min Similarity (optional)'), {
      target: { value: '0.5' },
    });
    expect(onChange).toHaveBeenLastCalledWith({
      topK: 5,
      taskType: 'RETRIEVAL_QUERY',
      minSimilarity: '0.5',
    });
  });
});

describe('SearchResultCard', () => {
  it('displays metadata, similarity score, distance, and whitespace-preserved content', () => {
    const content = 'function greet() {\n  return "hi";\n}';
    render(
      <SearchResultCard
        rank={1}
        chunk={{
          chunkId: 'doc-1:chunk:0',
          documentId: 'doc-1',
          filename: 'greet.ts',
          chunkIndex: 0,
          startLine: 10,
          endLine: 14,
          distance: 0.2826,
          similarity: 0.7174,
          content,
        }}
      />,
    );

    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('greet.ts')).toBeInTheDocument();
    expect(screen.getByText('Lines 10–14')).toBeInTheDocument();
    expect(screen.getByText('Chunk 0')).toBeInTheDocument();
    expect(screen.getByText('Similarity: 0.7174')).toBeInTheDocument();
    expect(screen.getByText('Distance: 0.2826')).toBeInTheDocument();
    expect(screen.getByText(/return "hi";/)).toBeInTheDocument();
  });
});
