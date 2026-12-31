import { Router, type RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { UPLOAD_LIMITS, type UploadedFileInput } from '../ingestion/types.js';
import { ingestDocuments } from '../services/documentIngestion.service.js';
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

export const documentRouter = Router();

documentRouter.post('/upload', handleUploadMiddleware, (req, res) => {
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

  const documents = ingestDocuments(inputs);

  res.status(201).json({
    status: 'ok',
    count: documents.length,
    documents,
  });
});
