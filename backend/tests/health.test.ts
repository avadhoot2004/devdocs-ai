import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createErrorHandler } from '../src/utils/errorHandler.js';
import { AppError } from '../src/utils/errors.js';

const testConfig = {
  FRONTEND_URL: 'http://localhost:5173',
  NODE_ENV: 'test' as const,
};

describe('GET /api/health', () => {
  it('returns 200 with expected health payload and CORS header', async () => {
    const app = createApp(testConfig);

    const response = await request(app)
      .get('/api/health')
      .set('Origin', testConfig.FRONTEND_URL);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      message: 'DevDocs AI backend is running',
    });
    expect(response.headers['access-control-allow-origin']).toBe(testConfig.FRONTEND_URL);
  });
});

describe('Error handling', () => {
  it('returns 404 JSON for unknown routes', async () => {
    const app = createApp(testConfig);

    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      status: 'error',
      code: 'NOT_FOUND',
      message: 'Route not found: GET /api/does-not-exist',
    });
  });

  it('handles AppError instances with their status code and code', async () => {
    const app = express();
    app.get('/fail-app', () => {
      throw new AppError('Invalid input', 400, 'BAD_REQUEST');
    });
    app.use(createErrorHandler('production'));

    const response = await request(app).get('/fail-app');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      status: 'error',
      code: 'BAD_REQUEST',
      message: 'Invalid input',
    });
  });

  it('hides unexpected internal error details in production', async () => {
    const app = express();
    app.get('/fail-unknown', () => {
      throw new Error('sensitive database stack detail');
    });
    app.use(createErrorHandler('production'));

    const response = await request(app).get('/fail-unknown');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      status: 'error',
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
    });
  });
});
