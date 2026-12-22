import axios, { AxiosError } from "axios";

const TOKEN_STORAGE_KEY = "aegistrace_auth_token";

function normalizeApiUrl(raw?: string): string {
  const cleaned = raw?.trim().replace(/\/+$/, "");
  if (!cleaned) {
    return "http://localhost:4000";
  }
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(cleaned);
  return `${isLocal ? "http" : "https"}://${cleaned}`;
}

export const API_BASE_URL = normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL);

export function getAuthToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30_000,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ path?: string; message?: string }>;
  };
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (error instanceof AxiosError) {
    const payload = error.response?.data as ApiErrorPayload | undefined;
    if (payload?.error?.details && payload.error.details.length > 0) {
      const firstDetail = payload.error.details[0];
      if (firstDetail?.message) {
        return firstDetail.message;
      }
    }
    if (payload?.error?.message) {
      return payload.error.message;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
