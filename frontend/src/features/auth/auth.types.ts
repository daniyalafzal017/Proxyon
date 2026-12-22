export interface Policy {
  id: string;
  workspaceId: string;
  piiRedactionEnabled: boolean;
  blockPromptInjection: boolean;
  loopDetectionLimit: number;
  maxTokensPerRequest: number;
  blockedTools: string[];
  hitlTools: string[];
}

export interface PublicUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface PublicWorkspace {
  id: string;
  name: string;
  gatewayId: string;
  upstreamBaseUrl: string;
  createdAt: string;
}

export interface WorkspaceWithPolicy extends PublicWorkspace {
  policy: Policy | null;
}

export interface SignupPayload {
  email: string;
  password: string;
  workspaceName?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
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
