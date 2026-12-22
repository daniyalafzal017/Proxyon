import { api } from '@/lib/api';
import type {
  LoginPayload,
  LoginResponse,
  MeResponse,
  SignupPayload,
  SignupResponse,
} from './auth.types';

export async function loginRequest(payload: LoginPayload): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>('/api/v1/auth/login', payload);
  return data;
}

export async function signupRequest(payload: SignupPayload): Promise<SignupResponse> {
  const { data } = await api.post<SignupResponse>('/api/v1/auth/signup', payload);
  return data;
}

export async function fetchMeRequest(): Promise<MeResponse> {
  const { data } = await api.get<MeResponse>('/api/v1/auth/me');
  return data;
}

export async function regenerateApiKeyRequest(workspaceId?: string): Promise<{
  workspaceId: string;
  gatewayId: string;
  apiKey: string;
}> {
  const { data } = await api.post<{
    workspaceId: string;
    gatewayId: string;
    apiKey: string;
  }>('/api/v1/auth/regenerate-key', workspaceId ? { workspaceId } : {});
  return data;
}
