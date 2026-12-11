#!/usr/bin/env node
// Local stub of the reference auth API (contracts/openapi.json) for development and tests.
// Node.js built-ins only. In memory, never bundled into the app, not for production use.
//
//   npm run auth:stub                 listens on http://127.0.0.1:4010
//   Demo account: demo@example.com / demo-password
//
// Environment: AUTH_STUB_PORT (4010), AUTH_STUB_HOST (127.0.0.1), ACCESS_TOKEN_TTL_SECONDS (900),
// REFRESH_TOKEN_TTL_SECONDS (2592000), REFRESH_REUSE_GRACE_SECONDS (10),
// REGISTRATION_ENABLED (true), AUTH_STUB_LATENCY_MS (0), AUTH_STUB_CONTROL (false).
//
// With AUTH_STUB_CONTROL=true, `POST /__stub/access-tokens/expire` expires every issued access
// token so that end-to-end tests can exercise refresh without waiting. It is not part of the
// contract.
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

export const DEMO_USER = {
  email: 'demo@example.com',
  password: 'demo-password',
  displayName: 'Demo User',
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FAILED_SIGN_INS_PER_MINUTE = 5;

function token(prefix) {
  return `${prefix}_${randomBytes(24).toString('base64url')}`;
}

/**
 * Creates the stub. `now` is injectable so tests can move time across the reuse grace window.
 * Returns { server, state, listen(port, host), close() }.
 */
export function createAuthStub({
  accessTokenTtlSeconds = 900,
  refreshTokenTtlSeconds = 30 * 24 * 3600,
  reuseGraceSeconds = 10,
  registrationEnabled = true,
  latencyMs = 0,
  controlEnabled = false,
  now = () => Date.now(),
} = {}) {
  const state = {
    users: new Map(), // email -> { id, email, password, displayName, roles }
    accessTokens: new Map(), // token -> { userId, expiresAt }
    refreshTokens: new Map(), // token -> { familyId, userId, expiresAt, rotatedAt }
    families: new Map(), // familyId -> { revoked }
    failedSignIns: new Map(), // email -> timestamps
    refreshCalls: 0,
  };

  const addUser = ({ email, password, displayName, roles = ['user'] }) => {
    const user = { id: randomUUID(), email: email.toLowerCase(), password, displayName, roles };
    state.users.set(user.email, user);
    return user;
  };
  addUser(DEMO_USER);

  const publicUser = ({ id, email, displayName, roles }) => ({ id, email, displayName, roles });

  const issuePair = (userId, familyId) => {
    const issuedAt = now();
    const accessToken = token('at');
    const refreshToken = token('rt');
    const accessTokenExpiresAt = issuedAt + accessTokenTtlSeconds * 1000;
    const refreshTokenExpiresAt = issuedAt + refreshTokenTtlSeconds * 1000;
    state.accessTokens.set(accessToken, { userId, expiresAt: accessTokenExpiresAt });
    state.refreshTokens.set(refreshToken, {
      familyId,
      userId,
      expiresAt: refreshTokenExpiresAt,
      rotatedAt: null,
    });
    return {
      accessToken,
      accessTokenExpiresAt: new Date(accessTokenExpiresAt).toISOString(),
      refreshToken,
      refreshTokenExpiresAt: new Date(refreshTokenExpiresAt).toISOString(),
      tokenType: 'Bearer',
    };
  };

  const revokeFamily = (familyId) => {
    const family = state.families.get(familyId);
    if (family) family.revoked = true;
  };

  const userById = (id) => [...state.users.values()].find((user) => user.id === id);

  // --- HTTP plumbing -------------------------------------------------------------------------

  const send = (res, status, body, requestId) => {
    const headers = { 'x-request-id': requestId };
    if (body === undefined) {
      res.writeHead(status, headers).end();
      return;
    }
    const isProblem = status >= 400;
    res
      .writeHead(status, {
        ...headers,
        'content-type': isProblem ? 'application/problem+json' : 'application/json',
      })
      .end(JSON.stringify(body));
  };

  const problem = (status, code, title, extra = {}) => ({
    status,
    body: { type: 'about:blank', title, status, code, ...extra },
  });

  const validationError = (errors) =>
    problem(422, 'VALIDATION_ERROR', 'Validation failed', {
      detail: 'The request body contains invalid fields.',
      errors,
    });

  const check = (body, rules) => {
    const errors = [];
    for (const [field, rule] of Object.entries(rules)) {
      const message = rule(body?.[field]);
      if (message) errors.push({ field, code: 'invalid', message });
    }
    return errors;
  };

  const required = (value) =>
    typeof value === 'string' && value.length > 0 ? null : 'is required';
  const email = (value) =>
    typeof value === 'string' && EMAIL.test(value) ? null : 'must be an email';
  const length = (min, max) => (value) =>
    typeof value === 'string' && value.length >= min && value.length <= max
      ? null
      : `must be ${min}-${max} characters`;

  const rateLimited = (address) => {
    const recent = (state.failedSignIns.get(address) ?? []).filter((at) => now() - at < 60_000);
    state.failedSignIns.set(address, recent);
    return recent.length >= MAX_FAILED_SIGN_INS_PER_MINUTE;
  };

  // --- Operations ----------------------------------------------------------------------------

  const routes = {
    'POST /v1/auth/sessions': (body) => {
      const errors = check(body, { email, password: required });
      if (errors.length) return validationError(errors);
      const address = body.email.toLowerCase();
      if (rateLimited(address)) return problem(429, 'RATE_LIMITED', 'Too many requests');
      const user = state.users.get(address);
      if (!user || user.password !== body.password) {
        state.failedSignIns.get(address).push(now());
        return problem(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
      }
      const familyId = randomUUID();
      state.families.set(familyId, { revoked: false });
      return { status: 201, body: issuePair(user.id, familyId) };
    },

    'POST /v1/auth/sessions/refresh': (body) => {
      state.refreshCalls += 1;
      const errors = check(body, { refreshToken: required });
      if (errors.length) return validationError(errors);
      const record = state.refreshTokens.get(body.refreshToken);
      const family = record && state.families.get(record.familyId);
      if (!record || !family || family.revoked || record.expiresAt <= now()) {
        return problem(401, 'REFRESH_TOKEN_INVALID', 'Invalid refresh token');
      }
      if (record.rotatedAt !== null) {
        if (now() - record.rotatedAt < reuseGraceSeconds * 1000) {
          // A concurrent or retried refresh: change nothing and issue nothing.
          return problem(401, 'REFRESH_TOKEN_SUPERSEDED', 'Refresh token superseded');
        }
        revokeFamily(record.familyId);
        return problem(401, 'REFRESH_TOKEN_REUSED', 'Refresh token reused');
      }
      // Validation and rotation happen in one synchronous step: exactly one caller wins.
      record.rotatedAt = now();
      return { status: 200, body: issuePair(record.userId, record.familyId) };
    },

    'POST /v1/auth/sessions/revoke': (body) => {
      const errors = check(body, { refreshToken: required });
      if (errors.length) return validationError(errors);
      const record = state.refreshTokens.get(body.refreshToken);
      if (record) revokeFamily(record.familyId);
      return { status: 204 };
    },

    'GET /v1/users/me': (_body, req) => {
      const header = req.headers.authorization ?? '';
      const access = header.startsWith('Bearer ') ? state.accessTokens.get(header.slice(7)) : null;
      const user = access && access.expiresAt > now() ? userById(access.userId) : null;
      if (!user) return problem(401, 'ACCESS_TOKEN_INVALID', 'Invalid access token');
      return { status: 200, body: publicUser(user) };
    },

    'POST /v1/users': (body) => {
      if (!registrationEnabled) return problem(404, 'NOT_FOUND', 'Not found');
      const errors = check(body, { email, password: length(12, 128), displayName: length(1, 60) });
      if (errors.length) return validationError(errors);
      if (body.password.toLowerCase().replace(/\s+/g, '') === 'password1234')
        return validationError([
          { field: 'password', code: 'commonPassword', message: 'Password is too common' },
        ]);
      if (state.users.has(body.email.toLowerCase())) {
        return problem(409, 'EMAIL_TAKEN', 'Email already registered');
      }
      const user = addUser({
        email: body.email,
        password: body.password,
        displayName: body.displayName,
      });
      return { status: 201, body: publicUser(user) };
    },
  };

  if (controlEnabled) {
    routes['POST /__stub/access-tokens/expire'] = (body) => {
      const address = body?.email;
      const user = state.users.get(address);
      if (address !== undefined && !user) return problem(404, 'NOT_FOUND', 'Not found');
      for (const record of state.accessTokens.values()) {
        if (!user || record.userId === user.id) record.expiresAt = 0;
      }
      return { status: 204 };
    };
  }

  const readJson = (req) =>
    new Promise((resolve) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        try {
          resolve(raw ? JSON.parse(raw) : undefined);
        } catch {
          resolve(undefined);
        }
      });
    });

  const server = createServer(async (req, res) => {
    const requestId = req.headers['x-request-id'] ?? randomUUID();
    const path = new URL(req.url ?? '/', 'http://stub').pathname;
    const handler = routes[`${req.method} ${path}`];
    const body = await readJson(req);
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    const result = handler ? handler(body, req) : problem(404, 'NOT_FOUND', 'Not found');
    send(res, result.status, result.body, requestId);
  });

  return {
    server,
    state,
    listen: (port = 4010, host = '127.0.0.1') =>
      new Promise((resolve) => {
        server.listen(port, host, () => resolve(server.address()));
      }),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

async function main() {
  const env = process.env;
  const stub = createAuthStub({
    accessTokenTtlSeconds: Number(env.ACCESS_TOKEN_TTL_SECONDS ?? 900),
    refreshTokenTtlSeconds: Number(env.REFRESH_TOKEN_TTL_SECONDS ?? 30 * 24 * 3600),
    reuseGraceSeconds: Number(env.REFRESH_REUSE_GRACE_SECONDS ?? 10),
    registrationEnabled: env.REGISTRATION_ENABLED !== 'false',
    latencyMs: Number(env.AUTH_STUB_LATENCY_MS ?? 0),
    controlEnabled: env.AUTH_STUB_CONTROL === 'true',
  });
  const address = await stub.listen(
    Number(env.AUTH_STUB_PORT ?? 4010),
    env.AUTH_STUB_HOST ?? '127.0.0.1',
  );
  console.log(`Auth stub listening on http://${address.address}:${address.port}`);
  console.log(`Demo account: ${DEMO_USER.email} / ${DEMO_USER.password}`);
  console.log('In-memory only; for local development and tests. Press Ctrl+C to stop.');
  const stop = () => {
    void stub.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
