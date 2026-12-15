import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  APP_NAME: z.string().default('english-ai-tutor'),

  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  HOST: z.string().default('127.0.0.1'),

  PORT: z.coerce.number().int().positive().default(5010),

  NVIDIA_API_KEY: z.string().min(1),

  NVIDIA_BASE_URL: z.string().url(),

  NVIDIA_TRANSLATION_MODEL: z.string().min(1),

  NVIDIA_TIMEOUT_MS: z.coerce.number().positive().default(30000),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error('[ENV] Invalid configuration', result.error.issues);

  process.exit(1);
}

export const env = result.data;
