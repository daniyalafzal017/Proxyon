import type { Policy } from '@/features/auth/auth.types';
import { api } from '@/lib/api';

export interface PolicyWorkspaceResponse {
  workspace: {
    id: string;
    name: string;
    gatewayId: string;
    upstreamBaseUrl: string;
  };
  policy: Policy;
}

export interface UpdatePolicyPayload {
  piiRedactionEnabled?: boolean;
  blockPromptInjection?: boolean;
  loopDetectionLimit?: number;
  maxTokensPerRequest?: number;
  blockedTools?: string[];
  hitlTools?: string[];
}

export async function fetchWorkspacePolicy(): Promise<PolicyWorkspaceResponse> {
  const { data } = await api.get<PolicyWorkspaceResponse>('/api/v1/policies');
  return data;
}

export async function updateWorkspacePolicy(
  payload: UpdatePolicyPayload,
): Promise<PolicyWorkspaceResponse> {
  const { data } = await api.patch<PolicyWorkspaceResponse>(
    '/api/v1/policies',
    payload,
  );
  return data;
}
