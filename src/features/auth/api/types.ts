/**
 * Types for the reference auth API, written by hand from contracts/openapi.json.
 * contract.test.ts fails if this file and the contract drift apart.
 */

export interface CreateSessionRequest {
  email: string;
  password: string;
  deviceName?: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface RegisterUserRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface TokenPair {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  tokenType: 'Bearer';
}

export interface CurrentUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export const AUTH_ERROR_CODES = {
  invalidCredentials: 'INVALID_CREDENTIALS',
  validation: 'VALIDATION_ERROR',
  rateLimited: 'RATE_LIMITED',
  refreshTokenInvalid: 'REFRESH_TOKEN_INVALID',
  refreshTokenSuperseded: 'REFRESH_TOKEN_SUPERSEDED',
  refreshTokenReused: 'REFRESH_TOKEN_REUSED',
  accessTokenInvalid: 'ACCESS_TOKEN_INVALID',
  emailTaken: 'EMAIL_TAKEN',
} as const;

/** Every operation of the contract: method, path and success status. */
export const AUTH_OPERATIONS = {
  createSession: { method: 'post', path: '/v1/auth/sessions', status: 201 },
  refreshSession: { method: 'post', path: '/v1/auth/sessions/refresh', status: 200 },
  revokeSession: { method: 'post', path: '/v1/auth/sessions/revoke', status: 204 },
  getCurrentUser: { method: 'get', path: '/v1/users/me', status: 200 },
  registerUser: { method: 'post', path: '/v1/users', status: 201 },
} as const;
