import 'server-only';

import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

import { site } from '@/core/config/site';

import { getAuthConfig } from '../config';
import { decodeSession, encodeSession, tokenKey, type Session } from './session-codec';

/** Only sign-in and sign-out can change the browser's active session generation. */
export const SESSION_COOKIE = `__Host-${site.cookiePrefix}-session`;

export interface StoredSession extends Session {
  generation: string;
}

const attributes = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;
const credentialName = (generation: string) => `${SESSION_COOKIE}-${generation}`;
const endedName = ({ generation, refreshToken }: StoredSession) =>
  `${credentialName(generation)}-ended-${tokenKey(refreshToken)}`;
const SELECTOR = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

/** The selector is `<generation>.<HMAC>`: only this server can point it at a credential. */
function selectorMac(generation: string): string {
  const key = hkdfSync('sha256', getAuthConfig().sessionSecret, Buffer.alloc(0), 'selector:v1', 32);
  return createHmac('sha256', Buffer.from(key)).update(generation).digest('base64url');
}

function selectedGeneration(selector: string | undefined): string | null {
  const [, generation, mac] = SELECTOR.exec(selector ?? '') ?? [];
  if (!generation || !mac) return null;
  const expected = Buffer.from(selectorMac(generation));
  return timingSafeEqual(expected, Buffer.from(mac)) ? generation : null;
}

export async function readSession(includeEnded = false): Promise<StoredSession | null> {
  const jar = await cookies();
  const generation = selectedGeneration(jar.get(SESSION_COOKIE)?.value);
  if (!generation) return null;
  const name = credentialName(generation);
  const session = decodeSession(jar.get(name)?.value, getAuthConfig().sessionSecret, name);
  if (!session || !(Date.parse(session.refreshTokenExpiresAt) > Date.now())) return null;
  const stored = { ...session, generation };
  return !includeEnded && jar.get(endedName(stored)) ? null : stored;
}

/** A refresh can only write credentials for its request's generation, never the selector. */
export async function writeRefreshedSession(session: Session, generation: string): Promise<void> {
  const name = credentialName(generation);
  (await cookies()).set(name, encodeSession(session, getAuthConfig().sessionSecret, name), {
    ...attributes,
    expires: new Date(session.refreshTokenExpiresAt),
  });
}

/** Retire only the exact failed credential. A rotated pair or different generation is unaffected. */
export async function endCredential(session: StoredSession): Promise<void> {
  (await cookies()).set(endedName(session), '1', {
    ...attributes,
    expires: new Date(session.refreshTokenExpiresAt),
  });
}

export async function activateSession(session: Session): Promise<void> {
  const generation = randomBytes(16).toString('base64url');
  await clearSession();
  await writeRefreshedSession(session, generation);
  (await cookies()).set(SESSION_COOKIE, `${generation}.${selectorMac(generation)}`, {
    ...attributes,
    // The selector carries no credentials. The encrypted cookie and its API expiry determine
    // the session lifetime, including when rotation extends the refresh token's idle deadline.
    maxAge: 30 * 24 * 60 * 60,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name === SESSION_COOKIE || name.startsWith(`${SESSION_COOKIE}-`)) {
      jar.set(name, '', { ...attributes, maxAge: 0 });
    }
  }
}

/**
 * Expires the session cookies this request carries that the selector does not select: credentials
 * and markers of earlier generations, which a response delayed across a sign-in or sign-out can
 * leave behind. Only names the request sent are touched, so a newer generation set by a
 * concurrent sign-in is never removed; the selector itself is never touched here.
 */
export async function clearInactiveCookies(): Promise<void> {
  const jar = await cookies();
  const generation = selectedGeneration(jar.get(SESSION_COOKIE)?.value);
  const active = generation ? credentialName(generation) : null;
  for (const { name } of jar.getAll()) {
    if (!name.startsWith(`${SESSION_COOKIE}-`)) continue;
    if (active && (name === active || name.startsWith(`${active}-ended-`))) continue;
    jar.set(name, '', { ...attributes, maxAge: 0 });
  }
}
