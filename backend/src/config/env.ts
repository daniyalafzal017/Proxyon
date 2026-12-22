import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  DEFAULT_UPSTREAM_BASE_URL: z
    .string()
    .url('DEFAULT_UPSTREAM_BASE_URL must be a valid URL')
    .default('https://api.openai.com/v1'),
  OPENAI_API_KEY: z.string().trim().min(1).optional(),
  GEMINI_API_KEY: z.string().trim().min(1).optional(),
});

const rawEnv = {
  ...process.env,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY?.trim() || undefined,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() || undefined,
};

const parsedEnv = envSchema.safeParse(rawEnv);

if (!parsedEnv.success) {
  const formattedErrors = parsedEnv.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');

  throw new Error(`Invalid environment configuration:\n${formattedErrors}`);
}

export type Env = z.infer<typeof envSchema>;
export const env: Readonly<Env> = Object.freeze(parsedEnv.data);
