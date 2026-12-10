import { vi } from 'vitest';

interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  path?: string;
  expires?: Date;
  maxAge?: number;
}

/**
 * An in-memory stand-in for the `next/headers` request boundary: the request's cookies and
 * headers, and the cookies a Route Handler or Server Action writes. Use with
 * `vi.mock('next/headers', () => nextHeadersMock)`.
 */
export const request = {
  cookies: new Map<string, string>(),
  written: new Map<string, { value: string; options: CookieOptions }>(),
  headers: new Headers(),
  reset() {
    this.cookies.clear();
    this.written.clear();
    this.headers = new Headers();
  },
};

const cookieStore = {
  get: (name: string) => {
    const value = request.cookies.get(name);
    return value === undefined ? undefined : { name, value };
  },
  set: vi.fn((name: string, value: string, options: CookieOptions = {}) => {
    request.written.set(name, { value, options });
    // Later reads in the same request see the new value, as in Next.js.
    if (value === '' || options.maxAge === 0) request.cookies.delete(name);
    else request.cookies.set(name, value);
  }),
};

export const nextHeadersMock = {
  cookies: () => Promise.resolve(cookieStore),
  headers: () => Promise.resolve(request.headers),
};
