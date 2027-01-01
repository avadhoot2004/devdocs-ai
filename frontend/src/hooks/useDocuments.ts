import { useCallback, useState } from 'react';
import { getDocumentChunks, uploadDocuments } from '../services/documents.api.ts';
import type { DocumentChunk, UploadedDocument } from '../types/documents.ts';

export interface ChunkInspectionState {
  documentId: string | null;
  filename: string | null;
  chunks: DocumentChunk[];
  isLoading: boolean;
  error: string | null;
}

const INITIAL_CHUNK_STATE: ChunkInspectionState = {
  documentId: null,
  filename: null,
  chunks: [],
  isLoading: false,
  error: null,
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function useDocuments() {
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [chunkState, setChunkState] = useState<ChunkInspectionState>(INITIAL_CHUNK_STATE);

  const upload = useCallback(async (files: File[]): Promise<boolean> => {
    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const response = await uploadDocuments(files);
      setDocuments((prev) => [...response.documents, ...prev]);
      const label = response.count === 1 ? 'document' : 'documents';
      setUploadSuccess(`Uploaded and indexed ${response.count} ${label}.`);
      return true;
    } catch (error) {
      setUploadError(getErrorMessage(error, 'Failed to upload documents.'));
      return false;
    } finally {
      setIsUploading(false);
    }
  }, []);

  const inspectDocument = useCallback(async (doc: Pick<UploadedDocument, 'documentId' | 'filename'>) => {
    setChunkState({
      documentId: doc.documentId,
      filename: doc.filename,
      chunks: [],
      isLoading: true,
      error: null,
    });

    try {
      const response = await getDocumentChunks(doc.documentId);
      setChunkState({
        documentId: response.documentId,
        filename: doc.filename,
        chunks: response.chunks,
        isLoading: false,
        error: null,
      });
    } catch (error) {
      setChunkState({
        documentId: doc.documentId,
        filename: doc.filename,
        chunks: [],
        isLoading: false,
        error: getErrorMessage(error, 'Failed to load stored chunks.'),
      });
    }
  }, []);

  const closeChunkViewer = useCallback(() => {
    setChunkState(INITIAL_CHUNK_STATE);
  }, []);

  const clearUploadFeedback = useCallback(() => {
    setUploadError(null);
    setUploadSuccess(null);
  }, []);

  return {
    documents,
    isUploading,
    uploadError,
    uploadSuccess,
    chunkState,
    upload,
    inspectDocument,
    closeChunkViewer,
    clearUploadFeedback,
  };
}
