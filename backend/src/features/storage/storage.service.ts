import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../config/db';
import { env } from '../../config/env';
import { traces, workspaces } from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';

let cachedS3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (
    !env.AWS_ACCESS_KEY_ID ||
    !env.AWS_SECRET_ACCESS_KEY ||
    !env.AWS_ENDPOINT_URL_S3 ||
    !env.AWS_REGION
  ) {
    throw AppError.internal('Neon Object Storage environment variables are not configured');
  }

  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: env.AWS_REGION,
      endpoint: env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  return cachedS3Client;
}

export interface ExportedTraceArtifact {
  bucket: string;
  key: string;
  presignedUrl: string;
  expiresInSeconds: number;
}

export async function exportTraceToStorage(
  userId: string,
  traceId: string,
): Promise<ExportedTraceArtifact> {
  const userWorkspaces = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.userId, userId));

  const workspaceIds = userWorkspaces.map((row) => row.id);
  if (workspaceIds.length === 0) {
    throw AppError.notFound('Trace not found');
  }

  const trace = await db.query.traces.findFirst({
    where: and(eq(traces.id, traceId), inArray(traces.workspaceId, workspaceIds)),
    with: {
      advisorReports: true,
    },
  });

  if (!trace) {
    throw AppError.notFound('Trace not found');
  }

  const s3 = getS3Client();
  const bucket = env.NEON_STORAGE_BUCKET;
  const key = `traces/${trace.workspaceId}/${trace.id}.json`;
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      branch: env.NEON_BRANCH ?? 'production',
      trace,
    },
    null,
    2,
  );

  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: Buffer.from(payload, 'utf8'),
      ContentType: 'application/json',
    }),
  );

  const expiresInSeconds = 3600;
  const presignedUrl = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: expiresInSeconds },
  );

  return {
    bucket,
    key,
    presignedUrl,
    expiresInSeconds,
  };
}

export async function listWorkspaceArtifacts(userId: string): Promise<{
  bucket: string;
  objects: Array<{ key: string; size: number; lastModified: string | null }>;
}> {
  const userWorkspaces = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.userId, userId));

  const primaryWorkspaceId = userWorkspaces[0]?.id;
  if (!primaryWorkspaceId) {
    return { bucket: env.NEON_STORAGE_BUCKET, objects: [] };
  }

  const s3 = getS3Client();
  const bucket = env.NEON_STORAGE_BUCKET;
  const response = await s3.send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: `traces/${primaryWorkspaceId}/`,
      MaxKeys: 50,
    }),
  );

  const objects = (response.Contents ?? [])
    .filter((item): item is typeof item & { Key: string } => Boolean(item.Key))
    .map((item) => ({
      key: item.Key,
      size: item.Size ?? 0,
      lastModified: item.LastModified ? item.LastModified.toISOString() : null,
    }));

  return { bucket, objects };
}
