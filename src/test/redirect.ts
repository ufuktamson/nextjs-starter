/** Runs code that should call Next.js `redirect()` and returns the redirect target. */
export async function redirectTarget(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT;')) {
      return digest.split(';')[2] ?? '';
    }
    throw error;
  }
  throw new Error('Expected a redirect');
}
