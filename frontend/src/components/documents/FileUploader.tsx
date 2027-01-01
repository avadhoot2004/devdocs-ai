import { useRef, useState } from 'react';

const SUPPORTED_EXTENSIONS = ['.ts', '.js', '.md', '.txt'] as const;
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 10;

interface FileUploaderProps {
  isUploading: boolean;
  uploadError: string | null;
  uploadSuccess: string | null;
  onUpload: (files: File[]) => Promise<boolean>;
  onClearFeedback: () => void;
}

function getExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf('.');
  return dotIndex >= 0 ? filename.slice(dotIndex).toLowerCase() : '';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileUploader({
  isUploading,
  uploadError,
  uploadSuccess,
  onUpload,
  onClearFeedback,
}: FileUploaderProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function addFiles(incoming: FileList | File[]) {
    onClearFeedback();
    const list = Array.from(incoming);
    const errors: string[] = [];
    const validToAdd: File[] = [];

    for (const file of list) {
      const ext = getExtension(file.name);
      if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)) {
        errors.push(`"${file.name}" has an unsupported extension. Allowed: ${SUPPORTED_EXTENSIONS.join(', ')}.`);
        continue;
      }
      if (file.size === 0) {
        errors.push(`"${file.name}" is empty.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`"${file.name}" exceeds the 2 MB size limit.`);
        continue;
      }
      validToAdd.push(file);
    }

    const combined = [...selectedFiles, ...validToAdd];
    if (combined.length > MAX_FILES_PER_REQUEST) {
      errors.push(`You can upload at most ${MAX_FILES_PER_REQUEST} files per request.`);
      setSelectedFiles(combined.slice(0, MAX_FILES_PER_REQUEST));
    } else {
      setSelectedFiles(combined);
    }

    setValidationErrors(errors);
  }

  function removeFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setValidationErrors([]);
  }

  async function handleSubmit() {
    if (selectedFiles.length === 0 || isUploading) {
      return;
    }

    setValidationErrors([]);
    const ok = await onUpload(selectedFiles);
    if (ok) {
      setSelectedFiles([]);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  return (
    <section
      aria-label="Upload documents"
      className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5"
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) {
            setIsDragging(true);
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!isUploading && e.dataTransfer.files.length > 0) {
            addFiles(e.dataTransfer.files);
          }
        }}
        className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition ${
          isDragging
            ? 'border-sky-400 bg-sky-400/10'
            : 'border-slate-700 bg-slate-950/60 hover:border-slate-600'
        }`}
      >
        <p className="text-sm font-medium text-slate-200">
          Drag and drop files here, or browse from your computer
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Supported: .ts, .js, .md, .txt &middot; Max 2 MB per file &middot; Up to 10 files
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".ts,.js,.md,.txt"
          disabled={isUploading}
          aria-label="Select files to upload"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              addFiles(e.target.files);
            }
          }}
          className="sr-only"
          id="devdocs-file-input"
        />

        <label
          htmlFor="devdocs-file-input"
          className={`mt-4 inline-flex cursor-pointer items-center rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700 ${
            isUploading ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          Choose Files
        </label>
      </div>

      {validationErrors.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
        >
          {validationErrors.map((err, idx) => (
            <li key={`${err}-${idx}`}>{err}</li>
          ))}
        </ul>
      )}

      {uploadError && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {uploadError}
        </p>
      )}

      {uploadSuccess && (
        <p
          role="status"
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
        >
          {uploadSuccess}
        </p>
      )}

      {selectedFiles.length > 0 && (
        <div className="space-y-3">
          <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950/60">
            {selectedFiles.map((file, index) => (
              <li
                key={`${file.name}-${file.size}-${index}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-200">{file.name}</span>
                  <span className="text-slate-400">{formatFileSize(file.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  disabled={isUploading}
                  aria-label={`Remove ${file.name}`}
                  className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isUploading || selectedFiles.length === 0}
              className="rounded-lg bg-sky-400 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isUploading ? 'Uploading...' : `Upload ${selectedFiles.length} File${selectedFiles.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
