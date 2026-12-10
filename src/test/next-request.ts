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

/** Sets environment variables for a whole test file; returns a function that restores them. */
export function setEnv(values: Record<string, string>): () => void {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
  };
}
