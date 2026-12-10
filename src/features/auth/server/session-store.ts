import 'server-only';

import { cookies } from 'next/headers';

import { site } from '@/core/config/site';

import { getAuthConfig } from '../config';
import { decodeSession, encodeSession, type Session } from './session-codec';

/** `__Host-` requires Secure, Path=/ and no Domain: the cookie cannot be set by a subdomain. */
export const SESSION_COOKIE = `__Host-${site.cookiePrefix}-session`;

/** Reads the session cookie. Readable everywhere on the server, including Server Components. */
export async function readSession(): Promise<Session | null> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  return decodeSession(value, getAuthConfig().sessionSecret, SESSION_COOKIE);
}

/**
 * Writes the session cookie. Only Route Handlers and Server Actions may call this (Next.js
 * rejects cookie writes during Server Component rendering).
 */
export async function writeSession(session: Session): Promise<void> {
  const expires = new Date(session.refreshTokenExpiresAt);
  (await cookies()).set(
    SESSION_COOKIE,
    encodeSession(session, getAuthConfig().sessionSecret, SESSION_COOKIE),
    { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires },
  );
}

export async function clearSession(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
