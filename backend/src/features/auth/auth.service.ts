import crypto from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../config/db';
import { env } from '../../config/env';
import { policies, users, workspaces, type Policy, type Workspace } from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';
import {
  generateApiKey,
  generateGatewayId,
  hashApiKey,
  hashPassword,
  verifyPassword,
} from '../../shared/utils/crypto';
import { signAccessToken } from './auth.middleware';
import type { LoginInput, SignupInput, UpdateWorkspaceInput } from './auth.schema';
import type {
  LoginResponse,
  MeResponse,
  PublicWorkspace,
  SignupResponse,
  WorkspaceWithPolicy,
} from './auth.types';

function toPublicWorkspace(workspace: Workspace): PublicWorkspace {
  return {
    id: workspace.id,
    name: workspace.name,
    gatewayId: workspace.gatewayId,
    upstreamBaseUrl: workspace.upstreamBaseUrl,
    createdAt: workspace.createdAt,
  };
}

async function getUserWorkspacesWithPolicies(
  userId: string,
): Promise<WorkspaceWithPolicy[]> {
  const rows = await db.query.workspaces.findMany({
    where: eq(workspaces.userId, userId),
    with: {
      policy: true,
    },
  });

  return rows.map((row) => ({
    ...toPublicWorkspace(row),
    policy: row.policy ?? null,
  }));
}

export async function signup(input: SignupInput): Promise<SignupResponse> {
  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, input.email),
    columns: { id: true },
  });

  if (existingUser) {
    throw AppError.conflict('An account with this email already exists');
  }

  const userId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  const policyId = crypto.randomUUID();

  const passwordHash = await hashPassword(input.password);
  const gatewayId = generateGatewayId();
  const plainApiKey = generateApiKey();
  const apiKeyHash = hashApiKey(plainApiKey);
  const workspaceName = input.workspaceName ?? 'Default Workspace';

  // neon-http supports atomic batch execution over a single HTTP round-trip
  const [insertedUsers, insertedWorkspaces, insertedPolicies] = await db.batch([
    db
      .insert(users)
      .values({
        id: userId,
        email: input.email,
        passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
        createdAt: users.createdAt,
      }),
    db
      .insert(workspaces)
      .values({
        id: workspaceId,
        userId,
        name: workspaceName,
        gatewayId,
        apiKeyHash,
        upstreamBaseUrl: env.DEFAULT_UPSTREAM_BASE_URL,
      })
      .returning(),
    db
      .insert(policies)
      .values({
        id: policyId,
        workspaceId,
      })
      .returning(),
  ]);

  const createdUser = insertedUsers[0];
  const createdWorkspace = insertedWorkspaces[0];
  const createdPolicy: Policy | undefined = insertedPolicies[0];

  if (!createdUser || !createdWorkspace || !createdPolicy) {
    throw AppError.internal('Failed to provision account and default workspace');
  }

  const token = signAccessToken({
    sub: createdUser.id,
    email: createdUser.email,
  });

  return {
    token,
    user: createdUser,
    workspace: toPublicWorkspace(createdWorkspace),
    apiKey: plainApiKey,
    policy: createdPolicy,
  };
}

export async function login(input: LoginInput): Promise<LoginResponse> {
  const user = await db.query.users.findFirst({
    where: eq(users.email, input.email),
  });

  if (!user) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const userWorkspaces = await getUserWorkspacesWithPolicies(user.id);
  const token = signAccessToken({
    sub: user.id,
    email: user.email,
  });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
    },
    workspaces: userWorkspaces,
  };
}

export async function getMe(userId: string): Promise<MeResponse> {
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: {
      id: true,
      email: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw AppError.unauthorized('User account no longer exists');
  }

  const userWorkspaces = await getUserWorkspacesWithPolicies(user.id);

  return {
    user,
    workspaces: userWorkspaces,
  };
}

export async function regenerateWorkspaceApiKey(
  userId: string,
  workspaceId?: string,
): Promise<{ workspaceId: string; gatewayId: string; apiKey: string }> {
  const workspace = workspaceId
    ? await db.query.workspaces.findFirst({
        where: and(eq(workspaces.id, workspaceId), eq(workspaces.userId, userId)),
        columns: { id: true, gatewayId: true },
      })
    : await db.query.workspaces.findFirst({
        where: eq(workspaces.userId, userId),
        orderBy: [asc(workspaces.createdAt)],
        columns: { id: true, gatewayId: true },
      });

  if (!workspace) {
    throw AppError.notFound('Workspace not found for authenticated user');
  }

  const plainApiKey = generateApiKey();
  const apiKeyHash = hashApiKey(plainApiKey);

  await db
    .update(workspaces)
    .set({ apiKeyHash })
    .where(eq(workspaces.id, workspace.id));

  return {
    workspaceId: workspace.id,
    gatewayId: workspace.gatewayId,
    apiKey: plainApiKey,
  };
}

export async function updateWorkspaceSettings(
  userId: string,
  input: UpdateWorkspaceInput,
): Promise<{ workspace: PublicWorkspace }> {
  const workspace = input.workspaceId
    ? await db.query.workspaces.findFirst({
        where: and(
          eq(workspaces.id, input.workspaceId),
          eq(workspaces.userId, userId),
        ),
      })
    : await db.query.workspaces.findFirst({
        where: eq(workspaces.userId, userId),
        orderBy: [asc(workspaces.createdAt)],
      });

  if (!workspace) {
    throw AppError.notFound('Workspace not found for authenticated user');
  }

  const patch: Partial<typeof workspaces.$inferInsert> = {};
  if (input.name !== undefined) {
    patch.name = input.name;
  }
  if (input.upstreamBaseUrl !== undefined) {
    patch.upstreamBaseUrl = input.upstreamBaseUrl.replace(/\/+$/, '');
  }

  const [updated] = await db
    .update(workspaces)
    .set(patch)
    .where(eq(workspaces.id, workspace.id))
    .returning();

  if (!updated) {
    throw AppError.internal('Failed to update workspace settings');
  }

  return { workspace: toPublicWorkspace(updated) };
}
