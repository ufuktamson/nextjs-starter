#!/usr/bin/env node
// Prepares local development. Creates .env.local from .env.example, then checks the setup:
// Node.js version and whether the dev server's port is free. It never overwrites .env.local and
// never prints a secret. .env.local is ignored by Git; production configuration is unaffected.
//
//   npm run setup              create .env.local if missing, then check
//   npm run setup -- --check   check only (runs before npm run dev)
// @module auth:start
// With the auth module, it also generates the session secret and sets the API to sign in with:
//   npm run setup -- --api-url http://127.0.0.1:4010   the local stub instead of the NestJS API
// @module auth:end
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { parseEnv as parseFile } from 'node:util';
import { fileURLToPath } from 'node:url';

const DEV_PORT = 3000;
// @module auth:start
/** Where the Tamson NestJS API listens after its own `npm run setup`. */
const LOCAL_API_URL = 'http://127.0.0.1:4000';
// @module auth:end

/** Reads KEY=value lines (comments ignored). */
export function parseEnv(text) {
  const values = new Map();
  for (const line of text.split('\n')) {
    const match = /^([A-Z0-9_]+)=([^\s#]*)/.exec(line.trim());
    if (match) values.set(match[1], match[2]);
  }
  return values;
}

/** Sets KEY=value on its existing line; keys the file does not have stay absent. */
export function setEnvValue(text, key, value) {
  return text.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`);
}

function canListen(port, host) {
  return new Promise((resolve) => {
    const server = createServer();
    // A host without that address family (no IPv6) cannot conflict.
    server.once('error', (error) =>
      resolve(['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)),
    );
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/** True when nothing listens on the port, locally or on every interface (as Docker publishes). */
export async function isPortFree(port) {
  for (const host of ['127.0.0.1', '0.0.0.0', '::']) {
    if (!(await canListen(port, host))) return false;
  }
  return true;
}

/** An absolute http(s) URL without a trailing slash, or the reason it is not. */
export function apiUrlProblem(value) {
  const url = URL.parse(value);
  if (
    !/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(value) ||
    value.endsWith('/') ||
    !url ||
    url.port === '0'
  ) {
    return 'The API URL must be an absolute http(s) URL without a trailing slash, e.g. http://127.0.0.1:4000';
  }
  if (url.username || url.password) return 'The API URL must not contain credentials';
  return undefined;
}

/** A random local secret: 32 bytes, base64url. */
export function newSecret() {
  return randomBytes(32).toString('base64url');
}

/** Builds .env.local from .env.example with the given values (keys the example defines). */
export function createEnv(example, values = {}) {
  let text = example;
  for (const [key, value] of Object.entries(values)) text = setEnvValue(text, key, value);
  const header =
    '# Created by `npm run setup` for local development. The secret is random and local:\n' +
    '# never commit this file or reuse it in production.\n\n';
  return `${header}${text}`;
}

/** Node.js engine floor (same major, at least the declared minimum). */
export function nodeVersionProblem(required, actual = process.versions.node) {
  const want = required
    .trim()
    .replace(/^(>=|v)/, '')
    .split(/\s/, 1)[0]
    .split('.')
    .map(Number);
  const have = actual.split('.').map(Number);
  const older = have[1] < want[1] || (have[1] === want[1] && (have[2] ?? 0) < (want[2] ?? 0));
  if (have[0] === want[0] && !older) return undefined;
  return (
    `Node.js ${required.trim()} is required; this is ${actual}. ` +
    'Switch with "nvm install && nvm use" (or "fnm use", or Volta), then run the command again.'
  );
}

/** Problems that stop `npm run dev` from working as expected, each with the fix. */
export async function checkSetup(root, { isFree = isPortFree, nodeVersion, port = DEV_PORT } = {}) {
  const problems = [];
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const nodeIssue = nodeVersionProblem(pkg.engines.node, nodeVersion);
  if (nodeIssue) problems.push(nodeIssue);
  if (!(await isFree(port))) {
    const next = port + 1;
    problems.push(
      `Port ${port} is already in use (another app, or the API?). Stop that process (find it ` +
        `with: lsof -nP -iTCP:${port} -sTCP:LISTEN), or run this app on another port with ` +
        `the matching origin: PORT=${next} SITE_URL=http://localhost:${next} npm run dev`,
    );
  }
  return problems;
}

// @module auth:start
function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}
// @module auth:end

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const checkOnly = process.argv.includes('--check');
  const envFile = path.join(root, '.env.local');
  if (!checkOnly) {
    const values = {};
    // @module auth:start
    const apiUrl = argument('--api-url') ?? LOCAL_API_URL;
    const issue = apiUrlProblem(apiUrl);
    if (issue) {
      console.error(`✖ ${issue}`);
      return 1;
    }
    values.SESSION_SECRET = newSecret();
    values.AUTH_API_URL = apiUrl;
    // @module auth:end
    if (existsSync(envFile)) {
      console.log('✔ .env.local already exists; it was left unchanged.');
    } else {
      const example = readFileSync(path.join(root, '.env.example'), 'utf8');
      writeFileSync(envFile, createEnv(example, values), { flag: 'wx', mode: 0o600 });
      console.log('✔ Created .env.local (never commit it).');
      console.log(`  Sign-in uses ${values.AUTH_API_URL}.`); // @module auth
    }
  } else if (!existsSync(envFile)) {
    console.log('ℹ No .env.local: development defaults apply. "npm run setup" creates one.');
  }
  const port = Number(process.env.PORT ?? DEV_PORT);
  const problems = await checkSetup(root, { port });
  for (const problem of problems) console.error(`✖ ${problem}`);
  if (problems.length === 0 && !checkOnly) console.log('✔ Local setup looks good.');
  return problems.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main();

export async function developmentPort(args, env, isFree = isPortFree) {
  let explicit = env.PORT;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '-p' || arg === '--port') explicit = args[++i] ?? '';
    else if (/^--port=|^-p./.test(arg)) explicit = arg.replace(/^(--port=|-p=?)/, '');
  }
  if (explicit !== undefined) {
    const port = Number(explicit);
    if (!/^\d+$/.test(explicit) || port < 1 || port > 65535)
      throw new Error('Use a port from 1 to 65535.');
    return port;
  }
  for (let port = DEV_PORT; port < DEV_PORT + 50; port++) if (await isFree(port)) return port;
  throw new Error('Free a port between 3000 and 3049 and retry npm run dev.');
}

export function developmentOrigin(port, configured) {
  return !configured || configured === 'http://localhost:3000'
    ? 'http://localhost:' + port
    : configured;
}

export function developmentFiles() {
  return Object.assign(
    {},
    ...['.env', '.env.development', '.env.local', '.env.development.local'].map((file) =>
      existsSync(file) ? parseFile(readFileSync(file, 'utf8')) : {},
    ),
  );
}
