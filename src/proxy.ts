import { NextResponse, type NextRequest } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';

import { isDevelopment } from '@/core/config/runtime';
import { routing } from '@/core/i18n/routing';
import { REQUEST_ID_HEADER, resolveRequestId } from '@/core/logging/request-id';
import { buildContentSecurityPolicy, createNonce } from '@/core/security/csp';

const handleI18nRouting = createIntlMiddleware(routing);

/**
 * Request interception (Next.js 16 `proxy.ts`, Node.js runtime). For every page and API request
 * it assigns a request ID and a CSP nonce, and for pages it applies locale routing.
 */
export default function proxy(request: NextRequest): NextResponse {
  const requestId = resolveRequestId(request.headers.get(REQUEST_ID_HEADER));
  const nonce = createNonce();
  const csp = buildContentSecurityPolicy({ nonce, development: isDevelopment });

  // Request headers read by Server Components (nonce, request ID) and by Next.js itself (CSP).
  request.headers.set(REQUEST_ID_HEADER, requestId);
  request.headers.set('x-nonce', nonce);
  request.headers.set('content-security-policy', csp);
  // The external path, so that Server Components can name the page to return to after sign-in.
  request.headers.set('x-request-path', `${request.nextUrl.pathname}${request.nextUrl.search}`); // @module auth

  const response = request.nextUrl.pathname.startsWith('/api/')
    ? NextResponse.next({ request: { headers: request.headers } })
    : handleI18nRouting(request);

  response.headers.set('content-security-policy', csp);
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export const config = {
  // Everything except build assets and files served from public/.
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|ico|txt|webmanifest)$).*)'],
};
