// Development only. Keep the demo API alive exactly as long as the app command.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
// @module auth:start
import { createAuthStub, DEMO_USER } from './auth-stub-server.mjs';
// @module auth:end
import { checkSetup, developmentFiles, developmentPort, developmentOrigin } from './setup-env.mjs';
const env = { ...process.env };
const args = process.argv.slice(2);
const local = developmentFiles();
const port = await developmentPort(args, env);
env.PORT = String(port);
env.SITE_URL ??= developmentOrigin(port, local.SITE_URL);
const problems = await checkSetup(process.cwd(), { port });
if (problems.length) throw new Error(problems.join('\n'));
if (port !== 3000) console.log('Open http://localhost:' + port);
// @module auth:start
let demo;
if (
  env.NODE_ENV !== 'production' &&
  (env.NEXT_PUBLIC_APP_ENV ?? local.NEXT_PUBLIC_APP_ENV) === 'development' &&
  local.TAMSON_LOCAL_DEMO === '1' &&
  local.AUTH_API_URL === 'http://127.0.0.1:4010' &&
  env.AUTH_API_URL === undefined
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
