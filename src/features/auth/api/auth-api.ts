import 'server-only';

import { createServerFetch, type ServerFetch } from '@/core/http/server-fetch';

import type { CreateSessionRequest, CurrentUser, RegisterUserRequest, TokenPair } from './types';

export interface AuthApi {
  createSession: (body: CreateSessionRequest, requestId?: string | null) => Promise<TokenPair>;
  refreshSession: (refreshToken: string, requestId?: string | null) => Promise<TokenPair>;
  revokeSession: (refreshToken: string, requestId?: string | null) => Promise<void>;
  getCurrentUser: (accessToken: string, requestId?: string | null) => Promise<CurrentUser>;
  registerUser: (body: RegisterUserRequest, requestId?: string | null) => Promise<CurrentUser>;
}

/** The reference auth API (contracts/openapi.json), called only from the Next.js server. */
export function createAuthApi(baseUrl: string, timeoutMs?: number): AuthApi {
  const call: ServerFetch = createServerFetch({ baseUrl, ...(timeoutMs ? { timeoutMs } : {}) });
  return {
    createSession: (body, requestId) =>
      call('/v1/auth/sessions', { method: 'POST', body, requestId }),
    refreshSession: (refreshToken, requestId) =>
      call('/v1/auth/sessions/refresh', { method: 'POST', body: { refreshToken }, requestId }),
    revokeSession: (refreshToken, requestId) =>
      call('/v1/auth/sessions/revoke', { method: 'POST', body: { refreshToken }, requestId }),
    getCurrentUser: (accessToken, requestId) => call('/v1/users/me', { accessToken, requestId }),
    registerUser: (body, requestId) => call('/v1/users', { method: 'POST', body, requestId }),
  };
}
