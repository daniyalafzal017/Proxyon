import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load env files from backend/ and monorepo root (.env.local is populated by `neon deploy`)
const candidateEnvFiles = [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../.env.local'),
  path.resolve(__dirname, '../../../.env'),
  path.resolve(__dirname, '../../../.env.local'),
];

for (const envPath of candidateEnvFiles) {
  dotenv.config({ path: envPath, override: false });
}

function optionalNonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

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
  OPENAI_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),

  // Neon Branch metadata
  NEON_BRANCH: z.string().min(1).optional(),
  NEON_BRANCH_ID: z.string().min(1).optional(),

  // Neon Auth
  NEON_AUTH_BASE_URL: z.string().url().optional(),
  NEON_AUTH_JWKS_URL: z.string().url().optional(),

  // Neon Functions
  NEON_FUNCTION_HOST_SUFFIX: z.string().min(1).optional(),

  // Neon Object Storage (S3-compatible)
  AWS_ACCESS_KEY_ID: z.string().min(1).optional(),
  AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  AWS_ENDPOINT_URL_S3: z.string().url().optional(),
  AWS_REGION: z.string().min(1).optional(),
  NEON_STORAGE_BUCKET: z.string().min(1).default('uploads'),

  // Neon AI Gateway
  NEON_AI_GATEWAY_TOKEN: z.string().min(1).optional(),
  NEON_AI_GATEWAY_BASE_URL: z.string().url().optional(),

  // Neon Realtime
  NEON_REALTIME_URL: z.string().url().optional(),
  NEON_REALTIME_SECRET: z.string().min(1).optional(),
});

const rawEnv = {
  ...process.env,
  DATABASE_URL_UNPOOLED: optionalNonEmpty(process.env.DATABASE_URL_UNPOOLED),
  OPENAI_API_KEY: optionalNonEmpty(process.env.OPENAI_API_KEY),
  GEMINI_API_KEY: optionalNonEmpty(process.env.GEMINI_API_KEY),
  NEON_BRANCH: optionalNonEmpty(process.env.NEON_BRANCH),
  NEON_BRANCH_ID: optionalNonEmpty(process.env.NEON_BRANCH_ID),
  NEON_AUTH_BASE_URL: optionalNonEmpty(process.env.NEON_AUTH_BASE_URL),
  NEON_AUTH_JWKS_URL: optionalNonEmpty(process.env.NEON_AUTH_JWKS_URL),
  NEON_FUNCTION_HOST_SUFFIX: optionalNonEmpty(process.env.NEON_FUNCTION_HOST_SUFFIX),
  AWS_ACCESS_KEY_ID: optionalNonEmpty(process.env.AWS_ACCESS_KEY_ID),
  AWS_SECRET_ACCESS_KEY: optionalNonEmpty(process.env.AWS_SECRET_ACCESS_KEY),
  AWS_ENDPOINT_URL_S3: optionalNonEmpty(process.env.AWS_ENDPOINT_URL_S3),
  AWS_REGION: optionalNonEmpty(process.env.AWS_REGION),
  NEON_STORAGE_BUCKET: optionalNonEmpty(process.env.NEON_STORAGE_BUCKET),
  NEON_AI_GATEWAY_TOKEN: optionalNonEmpty(process.env.NEON_AI_GATEWAY_TOKEN),
  NEON_AI_GATEWAY_BASE_URL: optionalNonEmpty(process.env.NEON_AI_GATEWAY_BASE_URL),
  NEON_REALTIME_URL: optionalNonEmpty(process.env.NEON_REALTIME_URL),
  NEON_REALTIME_SECRET: optionalNonEmpty(process.env.NEON_REALTIME_SECRET),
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
