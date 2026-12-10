// Types for tests that start the auth stub in-process (src/features/auth/*.test.ts).
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export declare const DEMO_USER: { email: string; password: string; displayName: string };

export interface AuthStubOptions {
  accessTokenTtlSeconds?: number;
  refreshTokenTtlSeconds?: number;
  reuseGraceSeconds?: number;
  registrationEnabled?: boolean;
  latencyMs?: number;
  controlEnabled?: boolean;
  now?: () => number;
}

export interface AuthStub {
  server: Server;
  state: { refreshCalls: number; users: Map<string, { id: string }> };
  listen: (port?: number, host?: string) => Promise<AddressInfo>;
  close: () => Promise<void>;
}

export declare function createAuthStub(options?: AuthStubOptions): AuthStub;
