import { describe, expect, it } from 'vitest';

import contract from '../../../contracts/openapi.json';
import {
  AUTH_ERROR_CODES,
  AUTH_OPERATIONS,
  type CreateSessionRequest,
  type CurrentUser,
  type RefreshTokenRequest,
  type RegisterUserRequest,
  type TokenPair,
} from './api/types';

import { registerSchema, signInSchema } from './schemas';

/**
 * The hand-written types in api/types.ts must match contracts/openapi.json. Each sample below
 * lists every property of its type (the compiler enforces that), and the test compares those
 * property lists with the contract's schemas.
 */
interface Schema {
  required?: string[];
  properties: Record<string, unknown>;
}
const schemas = contract.components.schemas as unknown as Record<string, Schema>;

const samples = {
  CreateSessionRequest: {
    email: '',
    password: '',
    deviceName: '',
  } satisfies Required<CreateSessionRequest>,
  RefreshTokenRequest: { refreshToken: '' } satisfies Required<RefreshTokenRequest>,
  RegisterUserRequest: {
    email: '',
    password: '',
    displayName: '',
  } satisfies Required<RegisterUserRequest>,
  TokenPair: {
    accessToken: '',
    accessTokenExpiresAt: '',
    refreshToken: '',
    refreshTokenExpiresAt: '',
    tokenType: 'Bearer',
  } satisfies Required<TokenPair>,
  CurrentUser: { id: '', email: '', displayName: '', roles: [] } satisfies Required<CurrentUser>,
};

/** Required properties according to the TypeScript types. */
const requiredInTypes: Record<keyof typeof samples, string[]> = {
  CreateSessionRequest: ['email', 'password'],
  RefreshTokenRequest: ['refreshToken'],
  RegisterUserRequest: ['displayName', 'email', 'password'],
  TokenPair: [
    'accessToken',
    'accessTokenExpiresAt',
    'refreshToken',
    'refreshTokenExpiresAt',
    'tokenType',
  ],
  CurrentUser: ['displayName', 'email', 'id', 'roles'],
};

interface Operation {
  operationId: string;
  responses: Record<string, { content?: Record<string, { examples?: Record<string, unknown> }> }>;
}
const operations = Object.entries(contract.paths).flatMap(([path, methods]) =>
  Object.entries(methods as Record<string, Operation>).map(([method, operation]) => ({
    path,
    method,
    operation,
  })),
);

describe('auth contract', () => {
  it.each(Object.keys(samples) as (keyof typeof samples)[])(
    '%s matches the contract schema',
    (name) => {
      const schema = schemas[name];
      expect(schema).toBeDefined();
      expect(Object.keys(samples[name]).sort()).toEqual(
        Object.keys(schema?.properties ?? {}).sort(),
      );
      expect([...(schema?.required ?? [])].sort()).toEqual([...requiredInTypes[name]].sort());
    },
  );

  it('matches the registration length in the local schema and preserves short sign-in', async () => {
    const { minLength, maxLength } =
      contract.components.schemas.RegisterUserRequest.properties.password;
    for (const password of ['x'.repeat(minLength), 'x'.repeat(maxLength)])
      await expect(registerSchema.validateAt('password', { password })).resolves.toBe(password);
    await expect(
      registerSchema.validateAt('password', { password: 'x'.repeat(minLength - 1) }),
    ).rejects.toThrow();
    await expect(
      registerSchema.validateAt('password', { password: 'x'.repeat(maxLength + 1) }),
    ).rejects.toThrow();
    await expect(signInSchema.validateAt('password', { password: 'short' })).resolves.toBe('short');
  });

  it('implements exactly the operations of the contract', () => {
    expect(operations.map((entry) => entry.operation.operationId).sort()).toEqual(
      Object.keys(AUTH_OPERATIONS).sort(),
    );
    for (const { path, method, operation } of operations) {
      const client = AUTH_OPERATIONS[operation.operationId as keyof typeof AUTH_OPERATIONS];
      expect({ path: client.path, method: client.method }).toEqual({ path, method });
      expect(Object.keys(operation.responses)).toContain(String(client.status));
    }
  });

  it('knows every error code the contract documents', () => {
    const documented = new Set(
      operations.flatMap(({ operation }) =>
        Object.values(operation.responses).flatMap((response) =>
          Object.keys(response.content?.['application/problem+json']?.examples ?? {}),
        ),
      ),
    );
    expect([...documented].sort()).toEqual(Object.values(AUTH_ERROR_CODES).sort());
  });
});
