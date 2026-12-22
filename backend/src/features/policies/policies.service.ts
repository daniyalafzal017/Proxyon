import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../config/db';
import { policies, workspaces, type Policy, type Workspace } from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';
import type { UpdatePolicyInput } from './policies.schema';

export interface PolicyWorkspaceSummary {
  id: string;
  name: string;
  gatewayId: string;
  upstreamBaseUrl: string;
}

export interface PolicyResponse {
  workspace: PolicyWorkspaceSummary;
  policy: Policy;
}

async function resolveUserWorkspace(
  userId: string,
  workspaceId?: string,
): Promise<Workspace & { policy: Policy | null }> {
  const workspace = workspaceId
    ? await db.query.workspaces.findFirst({
        where: and(eq(workspaces.id, workspaceId), eq(workspaces.userId, userId)),
        with: { policy: true },
      })
    : await db.query.workspaces.findFirst({
        where: eq(workspaces.userId, userId),
        orderBy: [asc(workspaces.createdAt)],
        with: { policy: true },
      });

  if (!workspace) {
    throw AppError.notFound('Workspace not found for authenticated user');
  }

  return workspace;
}

function toWorkspaceSummary(workspace: Workspace): PolicyWorkspaceSummary {
  return {
    id: workspace.id,
    name: workspace.name,
    gatewayId: workspace.gatewayId,
    upstreamBaseUrl: workspace.upstreamBaseUrl,
  };
}

export async function getWorkspacePolicy(
  userId: string,
  workspaceId?: string,
): Promise<PolicyResponse> {
  const workspace = await resolveUserWorkspace(userId, workspaceId);

  if (workspace.policy) {
    return {
      workspace: toWorkspaceSummary(workspace),
      policy: workspace.policy,
    };
  }

  const [createdPolicy] = await db
    .insert(policies)
    .values({ workspaceId: workspace.id })
    .returning();

  if (!createdPolicy) {
    throw AppError.internal('Failed to initialize workspace policy');
  }

  return {
    workspace: toWorkspaceSummary(workspace),
    policy: createdPolicy,
  };
}

export async function updateWorkspacePolicy(
  userId: string,
  input: UpdatePolicyInput,
  workspaceIdFromQuery?: string,
): Promise<PolicyResponse> {
  const targetWorkspaceId = input.workspaceId ?? workspaceIdFromQuery;
  const workspace = await resolveUserWorkspace(userId, targetWorkspaceId);

  const patchValues: Partial<typeof policies.$inferInsert> = {};
  if (input.piiRedactionEnabled !== undefined) {
    patchValues.piiRedactionEnabled = input.piiRedactionEnabled;
  }
  if (input.blockPromptInjection !== undefined) {
    patchValues.blockPromptInjection = input.blockPromptInjection;
  }
  if (input.loopDetectionLimit !== undefined) {
    patchValues.loopDetectionLimit = input.loopDetectionLimit;
  }
  if (input.maxTokensPerRequest !== undefined) {
    patchValues.maxTokensPerRequest = input.maxTokensPerRequest;
  }
  if (input.blockedTools !== undefined) {
    patchValues.blockedTools = input.blockedTools;
  }
  if (input.hitlTools !== undefined) {
    patchValues.hitlTools = input.hitlTools;
  }

  let updatedPolicy: Policy | undefined;

  if (workspace.policy) {
    const [updated] = await db
      .update(policies)
      .set(patchValues)
      .where(eq(policies.workspaceId, workspace.id))
      .returning();
    updatedPolicy = updated;
  } else {
    const [inserted] = await db
      .insert(policies)
      .values({
        workspaceId: workspace.id,
        ...patchValues,
      })
      .returning();
    updatedPolicy = inserted;
  }

  if (!updatedPolicy) {
    throw AppError.internal('Failed to update workspace policy');
  }

  return {
    workspace: toWorkspaceSummary(workspace),
    policy: updatedPolicy,
  };
}
