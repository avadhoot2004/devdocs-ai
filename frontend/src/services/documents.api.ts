import type {
  DocumentListResponse,
  StoredChunksResponse,
  UploadResponse,
} from '../types/documents.ts';
import { ApiError, requestJson } from './api.ts';

export async function listDocuments(): Promise<DocumentListResponse> {
  return requestJson<DocumentListResponse>('/api/documents', {
    method: 'GET',
  });
}

export async function uploadDocuments(files: File[]): Promise<UploadResponse> {
  if (files.length === 0) {
    throw new ApiError('Please select at least one file to upload.', 400, 'NO_FILES_SELECTED');
  }

  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  // Do not set Content-Type manually so the browser attaches the multipart boundary.
  return requestJson<UploadResponse>('/api/documents/upload', {
    method: 'POST',
    body: formData,
  });
}

export async function getDocumentChunks(documentId: string): Promise<StoredChunksResponse> {
  const trimmedId = documentId.trim();
  if (trimmedId.length === 0) {
    throw new ApiError('documentId must not be empty', 400, 'INVALID_DOCUMENT_ID');
  }

  return requestJson<StoredChunksResponse>(
    `/api/documents/${encodeURIComponent(trimmedId)}/chunks`,
    { method: 'GET' },
  );
}
