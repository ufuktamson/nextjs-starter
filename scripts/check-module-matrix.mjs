#!/usr/bin/env node
// Checks every valid selection of optional modules, with and without the Turkish locale, without
// installing anything: each selection is staged exactly as `npm run init` stages it
// (stageProject), linked to this checkout's node_modules, and run through the gates that module
// and locale removal can break: formatting as init does, lint, typecheck, Knip, the script tests
// and the identity, locale and residue checks. npm install and the Vitest suite stay with the real
// initializer, which CI runs for the full and minimal profiles; --tests adds the Vitest suite with
// coverage thresholds.
//
//   npm run check:modules                                  every valid selection
//   npm run check:modules -- --only auth,query --locales en,tr   one selection ("" for none)
//   npm run check:modules -- --jobs 2                      parallel selections (default 3)
//   npm run check:modules -- --tests                       also npm run test:coverage
//
// Uncommitted changes to tracked files are included (git stash create); nothing is written to
// the working tree. Setup-only: removed by initialization.
import { readFileSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findResidue,
  moduleSelectionProblems,
  stageProject,
  validModuleSelections,
  verifyStagedIdentity,
} from './init-project.mjs';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, validateInputs } from './lib/inputs.mjs';
import { npmCommand, npxCommand, run, runStreaming } from './lib/process.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const manifest = readJson('starter.modules.json');
const previousIdentity = readJson('site.identity.json');
const baseInputs = readJson('.github/ci/init-minimal.json');

// [name, command, args, prerequisite: later checks are meaningless if it fails]
const CHECKS = [
  ['format', npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], true],
  ['lint', npmCommand, ['run', 'lint']],
  ['typecheck', npmCommand, ['run', 'typecheck']],
  ['knip', npmCommand, ['run', 'knip']],
  ['script tests', npmCommand, ['run', 'test:scripts']],
];
const TESTS = ['tests', npmCommand, ['run', 'test:coverage']];

const list = (value) =>
  value
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

function parseArgs(argv) {
  const args = { only: undefined, locales: undefined, jobs: 3, tests: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--only') args.only = list(argv[++index] ?? '');
    else if (arg === '--locales') args.locales = list(argv[++index] ?? '');
    else if (arg === '--jobs') args.jobs = Math.max(1, Number(argv[++index]) || 1);
    else if (arg === '--tests') args.tests = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

/** Every locale list init accepts: the default locale plus any subset of the others. */
function localeSelections() {
  const others = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
  const selections = [];
  for (let mask = 0; mask < 2 ** others.length; mask += 1) {
    selections.push([DEFAULT_LOCALE, ...others.filter((_, bit) => mask & (2 ** bit))]);
  }
  return selections;
}

async function checkSelection(head, { kept, locales }, checks) {
  const removed = Object.keys(manifest.modules).filter((name) => !kept.includes(name));
  const removedLocales = SUPPORTED_LOCALES.filter((locale) => !locales.includes(locale));
  const inputs = { ...baseInputs, modules: kept, locales };
  const plan = { kept, removed, keptLocales: locales, removedLocales };
  const { staging, project, identity } = stageProject(
    root,
    head,
    inputs,
    plan,
    manifest,
    previousIdentity,
    { quiet: true },
  );
  const failures = [];
  try {
    symlinkSync(path.join(root, 'node_modules'), path.join(project, 'node_modules'), 'dir');
    for (const [name, command, args, prerequisite] of checks) {
      try {
        await runStreaming(command, args, { cwd: project });
      } catch (error) {
        failures.push({ name, output: error.output ?? error.message });
        if (prerequisite) return failures;
      }
    }
    // The lockfile is reconciled by step 4 (npm install), which this check does not run.
    const problems = [
      ...verifyStagedIdentity(project, identity, locales),
      ...findResidue(project, {
        manifest,
        removed,
        removedLocales,
        previousIdentity,
        identity,
      }).filter((finding) => !finding.startsWith('package-lock.json:')),
    ];
    if (problems.length > 0) failures.push({ name: 'residue', output: problems.join('\n') });
    return failures;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let selections;
  if (args.only || args.locales) {
    const selection = { kept: args.only ?? [], locales: args.locales ?? [DEFAULT_LOCALE] };
    const problems = [
      ...moduleSelectionProblems(manifest, selection.kept),
      ...validateInputs({ ...baseInputs, modules: selection.kept, locales: selection.locales })
        .problems,
    ];
    if (problems.length > 0) {
      console.error(`Invalid selection:\n  - ${problems.join('\n  - ')}`);
      return 2;
    }
    selections = [selection];
  } else {
    selections = validModuleSelections(manifest).flatMap((kept) =>
      localeSelections().map((locales) => ({ kept, locales })),
    );
  }
  const checks = args.tests ? [...CHECKS, TESTS] : CHECKS;
  const head =
    run('git', ['stash', 'create'], { cwd: root }) ||
    run('git', ['rev-parse', 'HEAD'], { cwd: root });
  console.log(
    `Checking ${selections.length} selection(s) of ${head.slice(0, 12)}, ${args.jobs} at a time`,
  );
  const failures = [];
  let next = 0;
  const worker = async () => {
    while (next < selections.length) {
      const selection = selections[next++];
      const modules = selection.kept.length > 0 ? selection.kept.join(',') : '(none)';
      const label = `${modules} [${selection.locales.join(',')}]`;
      const started = Date.now();
      const result = await checkSelection(head, selection, checks);
      const seconds = Math.round((Date.now() - started) / 1000);
      if (result.length > 0) {
        failures.push(...result.map((failure) => ({ label, ...failure })));
        const names = result.map((failure) => failure.name).join(', ');
        console.log(`FAIL ${label} (${names}; ${seconds}s)`);
      } else console.log(`PASS ${label} (${seconds}s)`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.jobs, selections.length) }, worker));
  for (const failure of failures) {
    const output = failure.output.trim().split('\n').slice(-30).join('\n');
    console.log(`\n--- ${failure.label}: ${failure.name}\n${output}`);
  }
  const failed = new Set(failures.map((failure) => failure.label)).size;
  console.log(`\n${selections.length - failed} of ${selections.length} selections passed`);
  return failures.length === 0 ? 0 : 1;
}

process.exitCode = await main();
