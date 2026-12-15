import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import {
  developmentPort,
  developmentOrigin,
  apiUrlProblem,
  checkSetup,
  createEnv,
  isPortFree,
  newSecret,
  nodeVersionProblem,
  parseEnv,
} from './setup-env.mjs';

const example = readFileSync(path.join(import.meta.dirname, '..', '.env.example'), 'utf8');
const busy =
  (...ports) =>
  async (port) =>
    !ports.includes(port);
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

describe('createEnv', () => {
  it('keeps the example values and sets only the keys the example defines', () => {
    const text = createEnv(example, { SITE_URL: 'http://localhost:3001', NOT_IN_EXAMPLE: 'x' });
    const env = parseEnv(text);
    assert.equal(env.get('SITE_URL'), 'http://localhost:3001');
    assert.equal(env.has('NOT_IN_EXAMPLE'), false);
    assert.match(text, /^# Created by `npm run setup`/);
  });

  it('generates distinct 32-byte secrets', () => {
    const secret = newSecret();
    assert.match(secret, /^[\w-]{43}$/);
    assert.notEqual(secret, newSecret());
  });

  // @module auth:start
  it('sets the session secret and the sign-in API', () => {
    const env = parseEnv(
      createEnv(example, { SESSION_SECRET: 's'.repeat(43), AUTH_API_URL: 'http://127.0.0.1:4010' }),
    );
    assert.equal(env.get('SESSION_SECRET'), 's'.repeat(43));
    assert.equal(env.get('AUTH_API_URL'), 'http://127.0.0.1:4010');
  });
  // @module auth:end

  it('accepts only absolute API URLs without a trailing slash', () => {
    assert.equal(apiUrlProblem('http://127.0.0.1:4010'), undefined);
    assert.match(apiUrlProblem('localhost:4000'), /absolute http\(s\) URL/);
    assert.match(apiUrlProblem('http://127.0.0.1:4000/'), /trailing slash/);
  });

  it('rejects credential-bearing URLs and invalid ports without echoing the input', () => {
    const issue = apiUrlProblem('https://demo:placeholder@api.example.com');
    assert.match(issue, /must not contain credentials/);
    assert.doesNotMatch(issue, /demo|placeholder/);
    for (const port of ['0', '65536', 'bad']) assert.ok(apiUrlProblem('http://localhost:' + port));
  });
});

describe('checkSetup', () => {
  const project = () => {
    const root = mkdtempSync(path.join(tmpdir(), 'setup-env-'));
    temps.push(root);
    writeFileSync(path.join(root, '.nvmrc'), '26\n');
    writeFileSync(path.join(root, 'package.json'), '{"engines":{"node":">=26.15.0 <27"}}');
    return root;
  };

  it('passes with a free port and explains a busy one', async () => {
    assert.deepEqual(await checkSetup(project(), { isFree: busy() }), []);
    const [problem] = await checkSetup(project(), { isFree: busy(3000) });
    assert.match(problem, /Port 3000 is already in use/);
    assert.match(problem, /PORT=3001 SITE_URL=http:\/\/localhost:3001 npm run dev/);
  });

  it('uses the package engine floor even with a major-only .nvmrc', async () => {
    const [problem] = await checkSetup(project(), { isFree: busy(), nodeVersion: '26.13.1' });
    assert.match(problem, />=26\.15\.0 <27/);
  });

  it('detects a real listener and a wrong Node.js version', async () => {
    const server = createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      assert.equal(await isPortFree(server.address().port), false);
    } finally {
      server.close();
    }
    assert.equal(nodeVersionProblem('26.15.0', '26.15.0'), undefined);
    assert.match(nodeVersionProblem('26.15.0', '25.1.0'), /nvm install && nvm use/);
  });

  it('detects a listener on every interface, as Docker publishes ports', async () => {
    const server = createServer();
    await new Promise((resolve) => server.listen(0, '0.0.0.0', resolve));
    try {
      assert.equal(await isPortFree(server.address().port), false);
    } finally {
      server.close();
    }
  });
});

it('uses the CLI port before PORT and aligns the default upload origin', async () => {
  for (const args of [['-p', '3123'], ['--port', '3123'], ['--port=3123'], ['-p3123']]) {
    assert.equal(await developmentPort(args, { PORT: '3111' }, busy(3000)), 3123);
  }
  assert.equal(await developmentPort([], { PORT: '3111' }), 3111);
  assert.equal(await developmentPort([], {}, busy(3000)), 3001);
  assert.equal(developmentOrigin(3111, 'http://localhost:3000'), 'http://localhost:3111');
  assert.equal(developmentOrigin(3111, 'https://custom.example'), 'https://custom.example');
  await assert.rejects(developmentPort(['-p', '0'], {}), /65535/);
});
