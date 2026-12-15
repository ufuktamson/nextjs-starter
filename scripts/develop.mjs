// Development only. Keep the demo API alive exactly as long as the app command.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
// @module auth:start
import { createAuthStub, DEMO_USER } from './auth-stub-server.mjs';
// @module auth:end
import { checkSetup, isPortFree } from './setup-env.mjs';
const env = { ...process.env };
const args = process.argv.slice(2);
if (!env.PORT && !env.SITE_URL && !args.some((arg) => /^(-p|--port)(=|$)/.test(arg))) {
  let port = 3000;
  while (port < 3050 && !(await isPortFree(port))) port++;
  if (port === 3050) throw new Error('Free a port between 3000 and 3049 and retry npm run dev.');
  env.PORT = String(port);
  if (port !== 3000) {
    const origin =
      existsSync('.env.local') && parseEnv(readFileSync('.env.local', 'utf8')).SITE_URL;
    if (!origin || origin === 'http://localhost:3000') env.SITE_URL = 'http://localhost:' + port;
    console.log('Open http://localhost:' + port);
  }
}
const problems = await checkSetup(process.cwd(), { port: Number(env.PORT ?? 3000) });
if (problems.length) throw new Error(problems.join('\n'));
// @module auth:start
const local = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
let demo;
if (
  env.NODE_ENV !== 'production' &&
  (env.NEXT_PUBLIC_APP_ENV ?? local.NEXT_PUBLIC_APP_ENV) === 'development' &&
  local.TAMSON_LOCAL_DEMO === '1' &&
  local.AUTH_API_URL === 'http://127.0.0.1:4010' &&
  env.AUTH_API_URL === undefined &&
  !existsSync('.env.development.local')
) {
  demo = createAuthStub();
  const address = await demo.listen(0);
  env.AUTH_API_URL = 'http://127.0.0.1:' + address.port;
  console.log(`Local sign-in demo: ${DEMO_USER.email} / ${DEMO_USER.password} (resets on exit)`);
}
// @module auth:end
const child = spawn(
  process.execPath,
  [createRequire(import.meta.url).resolve('next/dist/bin/next'), ...args],
  { stdio: 'inherit', env },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('error', (error) => console.error(error.message));
child.once('close', async (code, signal) => {
  await demo?.close(); // @module auth
  process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1);
});
