import path from 'node:path';
import dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

for (const envPath of [
  path.resolve(__dirname, '.env'),
  path.resolve(__dirname, '.env.local'),
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../.env.local'),
]) {
  dotenv.config({ path: envPath, override: false });
}

const migrationUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!migrationUrl) {
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL must be set for drizzle-kit');
}

export default defineConfig({
  schema: path
    .relative(process.cwd(), path.resolve(__dirname, 'src/db/schema.ts'))
    .replace(/\\/g, '/'),
  out: path
    .relative(process.cwd(), path.resolve(__dirname, 'drizzle'))
    .replace(/\\/g, '/'),
  dialect: 'postgresql',
  dbCredentials: {
    url: migrationUrl,
  },
  strict: true,
  verbose: true,
});
