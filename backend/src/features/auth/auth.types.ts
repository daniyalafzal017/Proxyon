import type { Policy } from '../../db/schema';

export interface JwtPayload {
  sub: string;
  email: string;
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export interface PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

export interface PublicWorkspace {
  id: string;
  name: string;
  gatewayId: string;
  upstreamBaseUrl: string;
  createdAt: Date;
}

export interface WorkspaceWithPolicy extends PublicWorkspace {
  policy: Policy | null;
}

export interface SignupResponse {
  token: string;
  user: PublicUser;
  workspace: PublicWorkspace;
  apiKey: string;
  policy: Policy;
}

export interface LoginResponse {
  token: string;
  user: PublicUser;
  workspaces: WorkspaceWithPolicy[];
}

export interface MeResponse {
  user: PublicUser;
  workspaces: WorkspaceWithPolicy[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}
