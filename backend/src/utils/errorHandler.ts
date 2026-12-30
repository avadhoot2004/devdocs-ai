import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from './errors.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
};

export function createErrorHandler(nodeEnv: string): ErrorRequestHandler {
  return (err: unknown, _req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        status: 'error',
        code: err.code,
        message: err.message,
      });
      return;
    }

    const message =
      nodeEnv === 'production'
        ? 'An unexpected internal error occurred'
        : err instanceof Error
          ? err.message
          : 'An unexpected internal error occurred';

    res.status(500).json({
      status: 'error',
      code: 'INTERNAL_ERROR',
      message,
    });
  };
}
