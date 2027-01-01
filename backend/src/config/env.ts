import { z } from 'zod/v3';

const envSchema = z.object({
  PORT: z.coerce
    .number()
    .int('PORT must be an integer')
    .min(1, 'PORT must be between 1 and 65535')
    .max(65535, 'PORT must be between 1 and 65535')
    .default(3001),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  FRONTEND_URL: z
    .string()
    .url('FRONTEND_URL must be a valid URL (e.g. http://localhost:5173)')
    .refine(
      (value) => value.startsWith('http://') || value.startsWith('https://'),
      'FRONTEND_URL must use http:// or https:// protocol',
    )
    .default('http://localhost:5173'),
  GEMINI_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  GEMINI_MODEL: z
    .string()
    .trim()
    .min(1, 'GEMINI_MODEL must not be empty')
    .default('gemini-3.8-flash'),
  GEMINI_TIMEOUT_MS: z.coerce
    .number()
    .int('GEMINI_TIMEOUT_MS must be an integer')
    .positive('GEMINI_TIMEOUT_MS must be a positive integer')
    .default(60000),
  GEMINI_EMBEDDING_MODEL: z
    .string()
    .trim()
    .min(1, 'GEMINI_EMBEDDING_MODEL must not be empty')
    .default('gemini-embedding-001'),
  EMBEDDING_DIMENSIONS: z.coerce
    .number()
    .int('EMBEDDING_DIMENSIONS must be an integer')
    .min(1, 'EMBEDDING_DIMENSIONS must be between 1 and 3072')
    .max(3072, 'EMBEDDING_DIMENSIONS must be between 1 and 3072')
    .default(768),
  CHROMA_HOST: z
    .string()
    .trim()
    .min(1, 'CHROMA_HOST must not be empty')
    .default('localhost'),
  CHROMA_PORT: z.coerce
    .number()
    .int('CHROMA_PORT must be an integer')
    .min(1, 'CHROMA_PORT must be between 1 and 65535')
    .max(65535, 'CHROMA_PORT must be between 1 and 65535')
    .default(8000),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): EnvConfig {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return result.data;
}
