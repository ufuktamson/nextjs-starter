import 'server-only';

import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

import type { TokenPair } from '../api/types';

/** What the session cookie holds. Tokens never reach browser JavaScript (httpOnly). */
export interface Session {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  /** The API's opaque user ID, for log lines and account scoping. Never an email. */
  userId: string;
}

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

function deriveKey(secret: Buffer): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), 'session-cookie:v1', 32));
}

/**
 * AES-256-GCM authenticated encryption. The cookie name is additional authenticated data, so a
 * value cannot be moved to another cookie. Format: `v1.<iv>.<ciphertext><tag>` in base64url.
 */
export function encodeSession(session: Session, secret: Buffer, cookieName: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  cipher.setAAD(Buffer.from(cookieName));
  const body = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()]);
  return [
    VERSION,
    iv.toString('base64url'),
    Buffer.concat([body, cipher.getAuthTag()]).toString('base64url'),
  ].join('.');
}

const isString = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Returns the session, or null for anything tampered, foreign, malformed or from an old key. */
export function decodeSession(
  value: string | undefined,
  secret: Buffer,
  cookieName: string,
): Session | null {
  if (!value) return null;
  const [version, ivText, payloadText, ...rest] = value.split('.');
  if (version !== VERSION || !ivText || !payloadText || rest.length > 0) return null;
  try {
    const iv = Buffer.from(ivText, 'base64url');
    const payload = Buffer.from(payloadText, 'base64url');
    if (iv.length !== IV_BYTES || payload.length <= TAG_BYTES) return null;
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAAD(Buffer.from(cookieName));
    decipher.setAuthTag(payload.subarray(payload.length - TAG_BYTES));
    const json = Buffer.concat([
      decipher.update(payload.subarray(0, payload.length - TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
    const data = JSON.parse(json) as Record<string, unknown>;
    const fields = [
      data.accessToken,
      data.accessTokenExpiresAt,
      data.refreshToken,
      data.refreshTokenExpiresAt,
      data.userId,
    ];
    if (!fields.every(isString)) return null;
    return data as unknown as Session;
  } catch {
    return null;
  }
}

export function sessionFromTokens(pair: TokenPair, userId: string): Session {
  return {
    accessToken: pair.accessToken,
    accessTokenExpiresAt: pair.accessTokenExpiresAt,
    refreshToken: pair.refreshToken,
    refreshTokenExpiresAt: pair.refreshTokenExpiresAt,
    userId,
  };
}

/** Access tokens are treated as expired this long before their expiry, to absorb clock skew. */
const EXPIRY_SKEW_MS = 10_000;

export function isAccessTokenExpired(session: Session, now = Date.now()): boolean {
  return Date.parse(session.accessTokenExpiresAt) - EXPIRY_SKEW_MS <= now;
}

/** An opaque, stable per-account value for keying client state (account isolation). */
export function accountScope(userId: string): string {
  return createHash('sha256').update(`account-scope:${userId}`).digest('base64url').slice(0, 16);
}

/** A non-reversible key for in-memory maps, so raw refresh tokens are not kept as map keys. */
export function tokenKey(refreshToken: string): string {
  return createHash('sha256').update(refreshToken).digest('base64url');
}
