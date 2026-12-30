import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('parseEnv', () => {
  it('returns defaults when optional values are omitted', () => {
    const config = parseEnv({});

    expect(config).toEqual({
      PORT: 3001,
      NODE_ENV: 'development',
      FRONTEND_URL: 'http://localhost:5173',
    });
  });

  it('parses valid explicit environment variables', () => {
    const config = parseEnv({
      PORT: '4000',
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://devdocs.example.com',
    });

    expect(config).toEqual({
      PORT: 4000,
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://devdocs.example.com',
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
});
