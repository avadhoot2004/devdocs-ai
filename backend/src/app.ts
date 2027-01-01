import cors from 'cors';
import express, { type Express } from 'express';
import type { EnvConfig } from './config/env.js';
import { createChatRouter } from './routes/chat.routes.js';
import { createDocumentRouter } from './routes/document.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createSearchRouter } from './routes/search.routes.js';
import {
  createCoreServices,
  type CoreServices,
  type CoreServicesConfig,
} from './services/createServices.js';
import { createErrorHandler, notFoundHandler } from './utils/errorHandler.js';

export type AppConfig = Pick<EnvConfig, 'FRONTEND_URL' | 'NODE_ENV'> &
  Required<Pick<CoreServicesConfig, 'GEMINI_MODEL' | 'GEMINI_TIMEOUT_MS' | 'GEMINI_EMBEDDING_MODEL' | 'EMBEDDING_DIMENSIONS' | 'CHROMA_HOST' | 'CHROMA_PORT'>> &
  Pick<CoreServicesConfig, 'GEMINI_API_KEY'>;

export type AppDependencies = CoreServices;

export function createApp(
  config: Pick<EnvConfig, 'FRONTEND_URL' | 'NODE_ENV'> & Partial<AppConfig>,
  injectedDeps?: Partial<AppDependencies>,
): Express {
  const app = express();

  app.use(
    cors({
      origin: config.FRONTEND_URL,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  const { embeddingService, vectorRepository, retrievalService, ragService } =
    createCoreServices(config, injectedDeps);

  app.use('/api/health', healthRouter);
  app.use(
    '/api/documents',
    createDocumentRouter({
      embeddingService,
      vectorRepository,
    }),
  );
  app.use('/api/search', createSearchRouter(retrievalService));
  app.use('/api/chat', createChatRouter(ragService));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.NODE_ENV));

  return app;
}
