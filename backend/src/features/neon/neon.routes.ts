import { sql } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../config/db';
import { env } from '../../config/env';

export const neonRouter = Router();

neonRouter.get('/status', async (_req, res) => {
  const results: Record<string, unknown> = {
    branch: env.NEON_BRANCH ?? null,
    branchId: env.NEON_BRANCH_ID ?? null,
  };

  // 1. Lakebase Postgres check
  try {
    const pgRes = await db.execute(
      sql`select current_database() as database, now()::text as server_time`,
    );
    results.postgres = { ok: true, rows: pgRes.rows };
  } catch (error) {
    results.postgres = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  // 2. Neon Auth JWKS check
  if (env.NEON_AUTH_JWKS_URL) {
    try {
      const jwksRes = await fetch(env.NEON_AUTH_JWKS_URL);
      const jwksBody = jwksRes.ok
        ? ((await jwksRes.json()) as { keys?: unknown[] })
        : null;
      results.auth = {
        ok: jwksRes.ok,
        status: jwksRes.status,
        baseUrl: env.NEON_AUTH_BASE_URL ?? null,
        keyCount: jwksBody?.keys?.length ?? 0,
      };
    } catch (error) {
      results.auth = {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  } else {
    results.auth = { ok: false, configured: false };
  }

  // 3. Neon Functions (`hello`) check
  if (env.NEON_BRANCH_ID && env.NEON_FUNCTION_HOST_SUFFIX) {
    const suffix = env.NEON_FUNCTION_HOST_SUFFIX.replace(/^\.+/, '');
    const fnUrl = `https://${env.NEON_BRANCH_ID}-hello.${suffix}/`;
    try {
      const fnRes = await fetch(fnUrl);
      const text = await fnRes.text();
      results.functions = {
        ok: fnRes.ok,
        status: fnRes.status,
        url: fnUrl,
        body: text,
      };
    } catch (error) {
      results.functions = {
        ok: false,
        url: fnUrl,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  } else {
    results.functions = { ok: false, configured: false };
  }

  // 4. Neon AI Gateway `/v1/models` check
  if (env.NEON_AI_GATEWAY_BASE_URL && env.NEON_AI_GATEWAY_TOKEN) {
    try {
      const gwRes = await fetch(
        `${env.NEON_AI_GATEWAY_BASE_URL.replace(/\/+$/, '')}/v1/models`,
        {
          headers: { Authorization: `Bearer ${env.NEON_AI_GATEWAY_TOKEN}` },
        },
      );
      const gwJson = (await gwRes.json()) as {
        data?: Array<{ id?: string; enabled?: boolean; unavailable_reason?: string }>;
      };
      const totalModels = gwJson.data?.length ?? 0;
      const enabledModels = gwJson.data?.filter((m) => m.enabled).length ?? 0;
      const sampleReason = gwJson.data?.[0]?.unavailable_reason ?? null;

      results.aiGateway = {
        ok: gwRes.ok,
        status: gwRes.status,
        totalModels,
        enabledModels,
        unavailableReason: enabledModels === 0 ? sampleReason : null,
      };
    } catch (error) {
      results.aiGateway = {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  } else {
    results.aiGateway = { ok: false, configured: false };
  }

  // 5. Object Storage & Realtime configuration summary
  results.objectStorage = {
    configured: Boolean(
      env.AWS_ACCESS_KEY_ID &&
        env.AWS_SECRET_ACCESS_KEY &&
        env.AWS_ENDPOINT_URL_S3 &&
        env.AWS_REGION,
    ),
    bucket: env.NEON_STORAGE_BUCKET,
    region: env.AWS_REGION ?? null,
  };

  results.realtime = {
    configured: Boolean(env.NEON_REALTIME_URL && env.NEON_REALTIME_SECRET),
    url: env.NEON_REALTIME_URL ?? null,
  };

  res.status(200).json(results);
});
