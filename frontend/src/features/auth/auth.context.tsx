'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from '@/lib/api';
import { fetchMeRequest, loginRequest, signupRequest } from './auth.api';
import type {
  LoginPayload,
  PublicUser,
  SignupPayload,
  WorkspaceWithPolicy,
} from './auth.types';

interface AuthContextValue {
  user: PublicUser | null;
  workspaces: WorkspaceWithPolicy[];
  activeWorkspace: WorkspaceWithPolicy | null;
  lastCreatedApiKey: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  signup: (payload: SignupPayload) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  clearLastCreatedApiKey: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<PublicUser | null>(null);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceWithPolicy[]>([]);
  const [lastCreatedApiKey, setLastCreatedApiKey] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const refreshMe = React.useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setWorkspaces([]);
      setIsLoading(false);
      return;
    }

    try {
      const me = await fetchMeRequest();
      setUser(me.user);
      setWorkspaces(me.workspaces);
    } catch {
      clearAuthToken();
      setUser(null);
      setWorkspaces([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = React.useCallback(async (payload: LoginPayload) => {
    const res = await loginRequest(payload);
    setAuthToken(res.token);
    setUser(res.user);
    setWorkspaces(res.workspaces);
    setLastCreatedApiKey(null);
  }, []);

  const signup = React.useCallback(async (payload: SignupPayload) => {
    const res = await signupRequest(payload);
    setAuthToken(res.token);
    setUser(res.user);
    setWorkspaces([{ ...res.workspace, policy: res.policy }]);
    setLastCreatedApiKey(res.apiKey);
  }, []);

  const logout = React.useCallback(() => {
    clearAuthToken();
    setUser(null);
    setWorkspaces([]);
    setLastCreatedApiKey(null);
    router.replace('/login');
  }, [router]);

  const clearLastCreatedApiKey = React.useCallback(() => {
    setLastCreatedApiKey(null);
  }, []);

  const activeWorkspace = workspaces[0] ?? null;

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      workspaces,
      activeWorkspace,
      lastCreatedApiKey,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      signup,
      logout,
      refreshMe,
      clearLastCreatedApiKey,
    }),
    [
      user,
      workspaces,
      activeWorkspace,
      lastCreatedApiKey,
      isLoading,
      login,
      signup,
      logout,
      refreshMe,
      clearLastCreatedApiKey,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
