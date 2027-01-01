import { Router, type RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { UPLOAD_LIMITS, type UploadedFileInput } from '../ingestion/types.js';
import {
  ingestAndStoreDocuments,
  type IngestionPipelineDependencies,
} from '../services/documentIngestion.service.js';
import { AppError } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: UPLOAD_LIMITS.maxFileSizeBytes,
    files: UPLOAD_LIMITS.maxFilesPerRequest,
  },
});

const handleUploadMiddleware: RequestHandler = (req, res, next) => {
  upload.array('files', UPLOAD_LIMITS.maxFilesPerRequest)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            `File exceeds the maximum allowed size of ${UPLOAD_LIMITS.maxFileSizeBytes} bytes (2 MB)`,
            413,
            'FILE_TOO_LARGE',
          ),
        );
        return;
      }

      if (err.code === 'LIMIT_FILE_COUNT') {
        next(
          new AppError(
            `Too many files uploaded. Maximum allowed per request is ${UPLOAD_LIMITS.maxFilesPerRequest}`,
            400,
            'TOO_MANY_FILES',
          ),
        );
        return;
      }

      next(new AppError(`Upload error: ${err.message}`, 400, 'UPLOAD_ERROR'));
      return;
    }

    next(err);
  });
};

export function createDocumentRouter(deps: IngestionPipelineDependencies): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const documents = await deps.vectorRepository.listDocuments();

    res.status(200).json({
      status: 'ok',
      count: documents.length,
      documents,
    });
  });

  router.post('/upload', handleUploadMiddleware, async (req, res) => {
    const uploadedFiles = req.files;

    if (!Array.isArray(uploadedFiles) || uploadedFiles.length === 0) {
      throw new AppError(
        'No files were uploaded. Please send at least one file in the "files" field.',
        400,
        'NO_FILES_UPLOADED',
      );
    }

    const inputs: UploadedFileInput[] = uploadedFiles.map((file) => ({
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      buffer: file.buffer,
    }));

    const documents = await ingestAndStoreDocuments(inputs, deps);

    res.status(201).json({
      status: 'ok',
      count: documents.length,
      documents,
    });
  });

  router.get('/:documentId/chunks', async (req, res) => {
    const documentId = req.params.documentId ?? '';
    const chunks = await deps.vectorRepository.getChunksByDocumentId(documentId);

    if (chunks.length === 0) {
      throw new AppError(
        `No stored chunks found for document "${documentId}"`,
        404,
        'DOCUMENT_NOT_FOUND',
      );
    }

    res.status(200).json({
      status: 'ok',
      documentId,
      chunkCount: chunks.length,
      chunks,
    });
  });

  return router;
}
