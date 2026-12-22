import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../config/db';
import { env } from '../../config/env';
import { workspaces } from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';

interface RealtimeServerModule {
  createRealtime: (options: {
    secret: string;
    url?: string;
    db: string;
  }) => {
    seal: (options: { query: unknown }) => Promise<unknown>;
  };
  rawSql: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => unknown;
}

const importEsm = new Function('specifier', 'return import(specifier)') as <T>(
  specifier: string,
) => Promise<T>;

let realtimeModulePromise: Promise<RealtimeServerModule> | null = null;

function loadRealtimeServer(): Promise<RealtimeServerModule> {
  if (!realtimeModulePromise) {
    realtimeModulePromise = importEsm<RealtimeServerModule>('@neon/realtime/server');
  }
  return realtimeModulePromise;
}

function extractDatabaseName(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    const dbName = parsed.pathname.replace(/^\/+/, '');
    return dbName || 'neondb';
  } catch {
    return 'neondb';
  }
}

export async function sealWorkspaceTracesQuery(
  userId: string,
  workspaceId?: string,
): Promise<{
  realtimeUrl: string;
  workspaceId: string;
  sealedQuery: unknown;
}> {
  if (!env.NEON_REALTIME_SECRET || !env.NEON_REALTIME_URL) {
    throw AppError.internal('Neon Realtime environment variables are not configured');
  }

  const workspace = workspaceId
    ? await db.query.workspaces.findFirst({
        where: and(eq(workspaces.id, workspaceId), eq(workspaces.userId, userId)),
        columns: { id: true },
      })
    : await db.query.workspaces.findFirst({
        where: eq(workspaces.userId, userId),
        orderBy: [asc(workspaces.createdAt)],
        columns: { id: true },
      });

  if (!workspace) {
    throw AppError.notFound('Workspace not found for authenticated user');
  }

  const { createRealtime, rawSql } = await loadRealtimeServer();
  const realtime = createRealtime({
    secret: env.NEON_REALTIME_SECRET,
    url: env.NEON_REALTIME_URL,
    db: extractDatabaseName(env.DATABASE_URL),
  });

  const liveQuery = rawSql(
    `SELECT id, workspace_id, session_id, model, verdict, risk_score, cost_usd, prompt_tokens, completion_tokens, latency_ms, created_at
     FROM traces
     WHERE workspace_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [workspace.id],
  );

  const sealedQuery = await realtime.seal({ query: liveQuery });

  return {
    realtimeUrl: env.NEON_REALTIME_URL,
    workspaceId: workspace.id,
    sealedQuery,
  };
}
