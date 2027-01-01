import { ChunkViewer } from '../components/documents/ChunkViewer.tsx';
import { DocumentList } from '../components/documents/DocumentList.tsx';
import { FileUploader } from '../components/documents/FileUploader.tsx';
import { useDocuments } from '../hooks/useDocuments.ts';

export function DocumentsPage() {
  const {
    documents,
    isUploading,
    uploadError,
    uploadSuccess,
    chunkState,
    upload,
    inspectDocument,
    closeChunkViewer,
    clearUploadFeedback,
  } = useDocuments();

  return (
    <section className="space-y-6" aria-labelledby="documents-heading">
      <header className="space-y-1.5 border-b border-slate-800 pb-4">
        <h2 id="documents-heading" className="text-2xl font-semibold tracking-tight text-white">
          Documents
        </h2>
        <p className="text-sm text-slate-400">
          Upload and manage your project documentation. Showing documents uploaded in this browser
          session.
        </p>
      </header>

      <FileUploader
        isUploading={isUploading}
        uploadError={uploadError}
        uploadSuccess={uploadSuccess}
        onUpload={upload}
        onClearFeedback={clearUploadFeedback}
      />

      <DocumentList
        documents={documents}
        activeDocumentId={chunkState.documentId}
        onInspect={(doc) => void inspectDocument(doc)}
      />

      <ChunkViewer state={chunkState} onClose={closeChunkViewer} />
    </section>
  );
}
