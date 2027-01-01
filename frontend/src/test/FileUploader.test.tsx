import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileUploader } from '../components/documents/FileUploader.tsx';

function makeFile(name: string, size = 100): File {
  const content = 'a'.repeat(size);
  return new File([content], name, { type: 'text/plain' });
}

describe('FileUploader', () => {
  it('selects valid files, allows removal, and calls onUpload on submit', async () => {
    const onUpload = vi.fn().mockResolvedValue(true);
    const onClearFeedback = vi.fn();

    render(
      <FileUploader
        isUploading={false}
        uploadError={null}
        uploadSuccess={null}
        onUpload={onUpload}
        onClearFeedback={onClearFeedback}
      />,
    );

    const input = screen.getByLabelText('Select files to upload');
    const fileA = makeFile('index.ts', 50);
    const fileB = makeFile('notes.md', 80);

    fireEvent.change(input, { target: { files: [fileA, fileB] } });

    expect(screen.getByText('index.ts')).toBeInTheDocument();
    expect(screen.getByText('notes.md')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove notes.md' }));
    expect(screen.queryByText('notes.md')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Upload 1 File' }));
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledWith([fileA]);
    });
  });

  it('rejects unsupported extensions, oversized files, and more than 10 files', () => {
    const onUpload = vi.fn();

    render(
      <FileUploader
        isUploading={false}
        uploadError={null}
        uploadSuccess={null}
        onUpload={onUpload}
        onClearFeedback={vi.fn()}
      />,
    );

    const input = screen.getByLabelText('Select files to upload');
    const oversized = new File(['x'], 'huge.ts', { type: 'text/plain' });
    Object.defineProperty(oversized, 'size', { value: 2 * 1024 * 1024 + 1 });

    fireEvent.change(input, {
      target: { files: [makeFile('script.py', 10), oversized] },
    });

    expect(screen.getByText(/unsupported extension/i)).toBeInTheDocument();
    expect(screen.getByText(/exceeds the 2 MB size limit/i)).toBeInTheDocument();

    const elevenFiles = Array.from({ length: 11 }, (_, i) => makeFile(`file${i}.ts`, 10));
    fireEvent.change(input, { target: { files: elevenFiles } });

    expect(screen.getByText(/at most 10 files per request/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload 10 Files' })).toBeInTheDocument();
  });

  it('shows upload error/success feedback and disables controls while uploading', () => {
    const { rerender } = render(
      <FileUploader
        isUploading={true}
        uploadError={null}
        uploadSuccess={null}
        onUpload={vi.fn()}
        onClearFeedback={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Select files to upload')).toBeDisabled();

    rerender(
      <FileUploader
        isUploading={false}
        uploadError="Upload failed"
        uploadSuccess={null}
        onUpload={vi.fn()}
        onClearFeedback={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Upload failed');

    rerender(
      <FileUploader
        isUploading={false}
        uploadError={null}
        uploadSuccess="Uploaded and indexed 1 document."
        onUpload={vi.fn()}
        onClearFeedback={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Uploaded and indexed 1 document.');
  });
});
