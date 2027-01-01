import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('parseEnv', () => {
  it('returns defaults when optional values are omitted', () => {
    const config = parseEnv({});

    expect(config).toEqual({
      PORT: 3001,
      NODE_ENV: 'development',
      FRONTEND_URL: 'http://localhost:5173',
      GEMINI_API_KEY: undefined,
      GEMINI_MODEL: 'gemini-3.8-flash',
      GEMINI_TIMEOUT_MS: 60000,
      GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      EMBEDDING_DIMENSIONS: 768,
      CHROMA_HOST: 'localhost',
      CHROMA_PORT: 8000,
    });
  });

  it('parses valid explicit environment variables', () => {
    const config = parseEnv({
      PORT: '4000',
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://devdocs.example.com',
      GEMINI_API_KEY: 'test-key-value',
      GEMINI_MODEL: 'gemini-3.5-flash',
      GEMINI_TIMEOUT_MS: '15000',
      GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      EMBEDDING_DIMENSIONS: '1536',
      CHROMA_HOST: 'chromadb',
      CHROMA_PORT: '8001',
    });

    expect(config).toEqual({
      PORT: 4000,
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://devdocs.example.com',
      GEMINI_API_KEY: 'test-key-value',
      GEMINI_MODEL: 'gemini-3.5-flash',
      GEMINI_TIMEOUT_MS: 15000,
      GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      EMBEDDING_DIMENSIONS: 1536,
      CHROMA_HOST: 'chromadb',
      CHROMA_PORT: 8001,
    });
  });

  it('throws a meaningful error when PORT is invalid', () => {
    expect(() => parseEnv({ PORT: 'not-a-number' })).toThrow(/Invalid environment configuration:.*PORT/);
    expect(() => parseEnv({ PORT: '70000' })).toThrow(/Invalid environment configuration:.*PORT/);
  });

  it('throws a meaningful error when NODE_ENV is unsupported', () => {
    expect(() => parseEnv({ NODE_ENV: 'staging' })).toThrow(/Invalid environment configuration:.*NODE_ENV/);
  });

  it('throws a meaningful error when FRONTEND_URL is not a valid URL', () => {
    expect(() => parseEnv({ FRONTEND_URL: 'localhost:5173' })).toThrow(
      /Invalid environment configuration:.*FRONTEND_URL/,
    );
  });

  it('throws meaningful errors for invalid EMBEDDING_DIMENSIONS, CHROMA_PORT, or GEMINI_TIMEOUT_MS', () => {
    expect(() => parseEnv({ EMBEDDING_DIMENSIONS: '4096' })).toThrow(
      /Invalid environment configuration:.*EMBEDDING_DIMENSIONS/,
    );
    expect(() => parseEnv({ CHROMA_PORT: '0' })).toThrow(
      /Invalid environment configuration:.*CHROMA_PORT/,
    );
    expect(() => parseEnv({ GEMINI_TIMEOUT_MS: '0' })).toThrow(
      /Invalid environment configuration:.*GEMINI_TIMEOUT_MS/,
    );
    expect(() => parseEnv({ GEMINI_TIMEOUT_MS: '-100' })).toThrow(
      /Invalid environment configuration:.*GEMINI_TIMEOUT_MS/,
    );
    expect(() => parseEnv({ GEMINI_TIMEOUT_MS: '12.5' })).toThrow(
      /Invalid environment configuration:.*GEMINI_TIMEOUT_MS/,
    );
  });
});
