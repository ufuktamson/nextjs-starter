import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ESLint } from 'eslint';

const eslint = new ESLint();
const app = 'src/app/api/health/route.ts';
const feature = 'src/features/feedback/server/actions.ts';
const core = 'src/core/security/origin.ts';

const use = (specifier) => `export * from '${specifier}';`;

for (const [filePath, specifier, allowed] of [
  [app, '@/features/feedback', true],
  [app, '../../../features/uploads/server', true], // @module uploads
  [app, '@/features/uploads/server/handle-upload', false], // @module uploads
  [app, '../../../features/feedback/server/actions', false],
  [app, '@/features/feedback/server/actions', false],
  [feature, '../../home', true],
  [feature, '../schemas', true],
  [feature, '../../home/components/home-page', false],
  [feature, '@/features/home/components/home-page', false],
  [feature, '../../../app/features', false],
  [core, '../../features/feedback', false],
  [core, '@/app/features', false],
]) {
  test(`${filePath} ${allowed ? 'allows' : 'rejects'} ${specifier}`, async () => {
    const [result] = await eslint.lintText(use(specifier), { filePath });
    assert.equal(
      result.messages.some((message) => message.fatal),
      false,
    );
    assert.equal(
      result.messages.some((message) => message.ruleId === 'project/module-boundaries'),
      !allowed,
    );
  });
}

test('rejects private entries in static dynamic imports and import types', async () => {
  const entries = [
    'export const load = () => import(`../../../features/feedback/server/actions`);',
    "export type Action = typeof import('@/features/feedback/server/actions');",
  ];
  for (const code of entries) {
    const [result] = await eslint.lintText(code, { filePath: app });
    assert.equal(
      result.messages.some((message) => message.fatal),
      false,
    );
    assert.equal(
      result.messages.some((message) => message.ruleId === 'project/module-boundaries'),
      true,
    );
  }
});
