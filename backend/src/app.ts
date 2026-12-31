import cors from 'cors';
import express, { type Express } from 'express';
import type { EnvConfig } from './config/env.js';
import { documentRouter } from './routes/document.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createErrorHandler, notFoundHandler } from './utils/errorHandler.js';

export function createApp(config: Pick<EnvConfig, 'FRONTEND_URL' | 'NODE_ENV'>): Express {
  const app = express();

  app.use(
    cors({
      origin: config.FRONTEND_URL,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/documents', documentRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.NODE_ENV));

  return app;
}
