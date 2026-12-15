#!/usr/bin/env node
// Initializes a project from this starter: site identity, locales, optional modules.
// Stage, verify, apply (engineering-standards ADR-0011). Node.js built-ins only.
//
//   npm run init                                   interactive
//   npm run init -- --config init.json [--yes]    non-interactive (CI, create-tamson-app)
//   npm run init -- --config init.json --dry-run  steps 1-2 and the plan; nothing is written
//
// The script never commits, pushes, contacts hosted services, writes credentials, or runs
// git reset, git clean or git checkout. Setup-only: it removes itself at the end.
import {
  featureChoices,
  finishSetup,
  languageName,
  nested,
  progress,
  projectSummary,
  verbose,
  welcome,
} from './lib/onboarding.mjs';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_LOCALE,
  deriveInputs,
  SUPPORTED_LOCALES,
  toCookiePrefix,
  toPackageName,
  validateCookiePrefix,
  validateDisplayName,
  validateInputs,
  validatePackageName,
  validateSiteUrl,
} from './lib/inputs.mjs';
import { createPrompter, PromptCancelled } from './lib/prompt.mjs';
import { npmCommand, npxCommand, run, runRaw, runStreaming } from './lib/process.mjs';
import { apiUrlProblem, createEnv, newSecret } from './setup-env.mjs';

/** Where the Tamson NestJS API listens after its own `npm run setup`. */
const LOCAL_API_URL = 'http://127.0.0.1:4000';
/** Where `npm run auth:stub` listens. */
const STUB_API_URL = 'http://127.0.0.1:4010';

const MANIFEST = 'starter.modules.json';
const IDENTITY = 'site.identity.json';
const MARKER_FILE = '.starter-kit.json';
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.css',
  '.txt',
  '.example',
  '',
]);
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'coverage',
  'playwright-report',
  'test-results',
]);

// --- Pure text transformations (unit tested) -------------------------------------------------

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Applies `@<kind> <name>` markers (`@module auth`, `@locale tr`). Removed names lose their tagged
 * lines and `:start`/`:end` blocks; kept names keep their code and lose only the marker comments.
 */
export function applyMarkers(text, kind, { removed = [], kept = [] }) {
  const tagText = `@${kind} `;
  if (!text.includes(tagText)) return text;
  const blockPattern = new RegExp(`@${kind} ([\\w-]+):(start|end)\\b`);
  const linePattern = new RegExp(`@${kind} ([\\w-]+)(?![\\w:-])`);
  const output = [];
  let skipping = null;
  for (const line of text.split('\n')) {
    const block = line.match(blockPattern);
    if (block) {
      const [, name, edge] = block;
      if (removed.includes(name)) {
        if (edge === 'start') skipping = name;
        else if (skipping === name) skipping = null;
        continue;
      }
      if (kept.includes(name)) continue; // drop the marker line itself
    }
    if (skipping) continue;
    const tag = line.match(linePattern);
    if (tag && removed.includes(tag[1])) continue;
    if (tag && kept.includes(tag[1])) {
      output.push(stripMarkerComment(line, `@${kind} ${tag[1]}`));
      continue;
    }
    output.push(line);
  }
  if (skipping) throw new Error(`Unterminated @${kind} ${skipping}:start block`);
  return output.join('\n');
}

function stripMarkerComment(line, markerText) {
  const marker = escapeRegExp(markerText);
  return line
    .replace(new RegExp(`\\s*\\/\\/\\s*${marker}(?:\\s*\\([^)]*\\))?\\s*$`), '')
    .replace(new RegExp(`\\s*#\\s*${marker}\\s*$`), '')
    .replace(new RegExp(`\\s*\\{?\\/\\*\\s*${marker}\\s*\\*\\/\\}?\\s*$`), '')
    .replace(new RegExp(`\\s*<!--\\s*${marker}\\s*-->`, 'g'), '');
}

/** Removes `@setup:start` ... `@setup:end` blocks (template-only content). */
export function removeSetupBlocks(text) {
  if (!text.includes('@setup:')) return text;
  const output = [];
  let skipping = false;
  for (const line of text.split('\n')) {
    if (/@setup:start\b/.test(line)) {
      skipping = true;
      continue;
    }
    if (/@setup:end\b/.test(line)) {
      skipping = false;
      continue;
    }
    if (!skipping) output.push(line);
  }
  if (skipping) throw new Error('Unterminated @setup:start block');
  return output.join('\n');
}

export function setPackageMetadata(pkg, inputs, removedModules, manifest) {
  const next = JSON.parse(JSON.stringify(pkg));
  next.name = inputs.packageName;
  next.version = '0.1.0';
  next.description = inputs.description;
  next.author = inputs.copyrightHolder;
  for (const name of removedModules) {
    const module = manifest.modules[name];
    for (const dependency of module.packages ?? []) {
      delete next.dependencies?.[dependency];
      delete next.devDependencies?.[dependency];
    }
    for (const script of module.scripts ?? []) delete next.scripts?.[script];
  }
  return next;
}

export function setCopyright(license, holder, year) {
  return license.replace(/^Copyright \(c\) .*$/m, () => `Copyright (c) ${year} ${holder}`);
}

/** Replaces the first level-one heading and the paragraph after it. */
export function setReadmeTitle(readme, title, description) {
  return readme.replace(
    /^# .*\n(?:\n(?!#)[^\n]+(?:\n[^\n#][^\n]*)*)?/m,
    `# ${title}\n\n${description}`,
  );
}

/** Modules each profile keeps; "custom" is any other selection. */
export function profileModules(manifest, profile) {
  const all = Object.keys(manifest.modules);
  if (profile === 'full') return all;
  if (profile === 'minimal') return [];
  if (profile === 'recommended') return all.filter((name) => manifest.modules[name].recommended);
  throw new Error(`Unknown profile "${profile}"`);
}

export function deriveProfile(manifest, keptModules) {
  const same = (profile) => profileModules(manifest, profile).join() === keptModules.join();
  // Full first: when every module is recommended, the full profile keeps its name.
  return ['full', 'minimal', 'recommended'].find(same) ?? 'custom';
}

/**
 * Selecting a module also selects what it needs; deselecting one also deselects what needs it.
 * Returns the selection in manifest order.
 */
export function toggleModule(manifest, kept, name, on) {
  const next = new Set(kept);
  const visit = (current) => {
    if (on ? next.has(current) : !next.has(current)) return;
    if (on) next.add(current);
    else next.delete(current);
    const related = on
      ? (manifest.modules[current].dependsOn ?? [])
      : Object.keys(manifest.modules).filter((other) =>
          (manifest.modules[other].dependsOn ?? []).includes(current),
        );
    for (const other of related) visit(other);
  };
  visit(name);
  return Object.keys(manifest.modules).filter((module) => next.has(module));
}

/** True for a locale message catalog: `messages/<locale>.json` anywhere in the tree. */
/**
 * Problems with a selection of optional modules to keep: unknown or repeated names, and kept
 * modules whose dependencies are not kept (`dependsOn` in starter.modules.json).
 */
export function moduleSelectionProblems(manifest, kept) {
  const known = Object.keys(manifest.modules);
  const problems = [];
  for (const [index, name] of kept.entries()) {
    if (kept.indexOf(name) !== index) {
      problems.push(`Module "${name}" is listed twice`);
      continue;
    }
    if (!manifest.modules[name]) {
      problems.push(`Unknown module "${name}" (modules: ${known.join(', ')})`);
    }
    for (const dependency of manifest.modules[name]?.dependsOn ?? []) {
      if (!kept.includes(dependency)) {
        problems.push(
          `Module "${name}" requires "${dependency}": keep "${dependency}" too, or remove "${name}"`,
        );
      }
    }
  }
  return problems;
}

/** Every valid selection of optional modules, in manifest order (used by the module matrix). */
export function validModuleSelections(manifest) {
  const names = Object.keys(manifest.modules);
  const selections = [];
  for (let mask = 0; mask < 2 ** names.length; mask += 1) {
    const kept = names.filter((_, bit) => mask & (2 ** bit));
    if (moduleSelectionProblems(manifest, kept).length === 0) selections.push(kept);
  }
  return selections;
}

export function isLocaleCatalog(file, locale) {
  const parts = file.split(/[\\/]/);
  return parts.at(-1) === `${locale}.json` && parts.at(-2) === 'messages';
}

// --- File helpers ----------------------------------------------------------------------------

function isTextFile(file) {
  const base = path.basename(file);
  if (base.startsWith('.') && !base.includes('.', 1)) return true; // .gitignore, .npmrc
  if (base === 'Dockerfile') return true;
  return TEXT_EXTENSIONS.has(path.extname(file));
}

function walk(dir, base = dir, skip = SKIP_DIRS) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skip.has(entry.name)) files.push(...walk(path.join(dir, entry.name), base, skip));
    } else if (entry.isFile()) {
      files.push(path.relative(base, path.join(dir, entry.name)));
    }
  }
  return files;
}

function transformTextFiles(root, transform, { exclude = () => false } = {}) {
  for (const file of walk(root)) {
    if (exclude(file) || !isTextFile(file)) continue;
    const full = path.join(root, file);
    const before = readFileSync(full, 'utf8');
    const after = transform(before, file);
    if (after !== before) writeFileSync(full, after);
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function removeEmptyParents(root, file) {
  let dir = path.dirname(path.join(root, file));
  while (dir.startsWith(root) && dir !== root) {
    try {
      if (readdirSync(dir).length > 0) return;
      rmdirSync(dir);
    } catch {
      return;
    }
    dir = path.dirname(dir);
  }
}

/** Files of the staged project that git would track: honors .gitignore, skips node_modules. */
function listProjectFiles(project) {
  run('git', ['init', '--quiet'], { cwd: project });
  const files = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: project,
  });
  rmSync(path.join(project, '.git'), { recursive: true, force: true });
  return files.split('\0').filter(Boolean);
}

const isUnder = (entries) => (file) =>
  entries.some((entry) => file === entry || file.startsWith(`${entry}/`));

// --- Inputs ----------------------------------------------------------------------------------

function parseArgs(argv) {
  const args = { config: null, dryRun: false, yes: false, keepStaging: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--config') args.config = argv[++index];
    else if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--yes') args.yes = true;
    else if (arg === '--keep-staging') args.keepStaging = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

const firstProblem = (problems) => problems[0];

/** Asks for the profile, then (for Custom) each optional module. */
async function promptModules(prompter, manifest) {
  const recommended = profileModules(manifest, 'recommended');
  const profile = await prompter.select('Which features do you want?', [
    {
      value: 'recommended',
      label: 'Recommended',
      description:
        'Start with a practical set of features for most projects. Review your choices before creating it.',
    },
    {
      value: 'full',
      label: 'Full',
      description:
        'Try every optional feature, including the ones you can leave out of a smaller project.',
    },
    {
      value: 'minimal',
      label: 'Minimal',
      description: 'No optional features: pages, themes, languages, security headers only.',
    },
    {
      value: 'custom',
      label: 'Custom',
      description: 'Read what each feature does and pick only what you need.',
    },
  ]);
  if (profile !== 'custom') return profileModules(manifest, profile);
  return prompter.multiSelect('Choose the features to keep', featureChoices(manifest), {
    initial: recommended,
    toggle: (kept, name, on) => toggleModule(manifest, kept, name, on),
    validate: (kept) => moduleSelectionProblems(manifest, kept)[0],
  });
}

async function promptInputs(manifest, previousIdentity, prompter) {
  prompter.heading('Set up your Next.js app');
  prompter.note(
    'A few questions; press Enter to accept a suggestion. Everything can be changed later.',
  );
  const displayName = await prompter.text('Site name', {
    hint: 'Shown in the header, page titles and footer, e.g. "Acme Portal".',
    validate: (value) => firstProblem(validateDisplayName(value)),
  });
  const description = await prompter.text('One-sentence description', {
    initial: `${displayName}, a web app built with Next.js.`,
    hint: 'Used in README.md and package.json.',
    validate: (value) => (value ? undefined : 'A description is required'),
  });
  const copyrightHolder = await prompter.text('Who owns this code?', {
    hint:
      'Enter the person or company that owns the code, for example Maya Chen or Acme Ltd. ' +
      'The name you enter appears in the MIT license. Check with your employer or client if you are unsure.',
    validate: (value) => (value ? undefined : 'Enter the owner as it should appear in LICENSE'),
  });
  let siteUrl = previousIdentity.siteUrl;
  const modules = await promptModules(prompter, manifest);
  const locales = await prompter.select('Languages', [
    {
      value: ['en', 'tr'],
      label: 'English + Turkish example',
      description: 'English is the default. Turkish under /tr shows how to add another language.',
    },
    {
      value: ['en'],
      label: 'English only',
      description: 'Keep just English. You can add translations later.',
    },
  ]);
  let localApiUrl;
  if (modules.includes('auth')) {
    localApiUrl = await prompter.select('Which API should sign-in use during development?', [
      {
        value: undefined,
        label: 'Local demo (recommended)',
        description: 'Try sign-in immediately. The demo starts with the app and resets on exit.',
      },
      {
        value: LOCAL_API_URL,
        label: 'Tamson NestJS API',
        description: `The API from create-tamson-app, at ${LOCAL_API_URL} (its default).`,
      },
      { value: 'other', label: 'Another URL' },
    ]);
    if (localApiUrl === 'other') {
      localApiUrl = await prompter.text('API URL', {
        initial: LOCAL_API_URL,
        validate: apiUrlProblem,
      });
    }
  }

  let { packageName, cookiePrefix } = deriveInputs({ displayName });
  packageName ??= '';
  cookiePrefix ??= '';
  const ready = packageName !== '' && validatePackageName(packageName).length === 0;
  const review = !ready
    ? true
    : await prompter.select('Advanced settings', [
        { value: false, label: 'Use development defaults', description: 'Recommended.' },
        { value: true, label: 'Edit advanced settings' },
      ]);
  if (review) {
    siteUrl = await prompter.text('Production web address', {
      initial: siteUrl,
      hint: 'Enter the HTTPS origin you will deploy to, or keep the placeholder for local development.',
      validate: (value) => firstProblem(validateSiteUrl(value)),
    });
    packageName = await prompter.text('npm package name', {
      initial: packageName,
      hint: 'Lowercase words joined by hyphens.',
      validate: (value) => firstProblem(validatePackageName(value)),
    });
    cookiePrefix = await prompter.text('Cookie and storage name prefix', {
      initial: toCookiePrefix(packageName),
      hint: 'Names the session cookie (__Host-<prefix>-session) and browser storage keys.',
      validate: (value) => firstProblem(validateCookiePrefix(value)),
    });
  } else {
    packageName ||= toPackageName(displayName);
  }
  return {
    displayName,
    packageName,
    description,
    copyrightHolder,
    siteUrl,
    locales,
    cookiePrefix,
    modules,
    ...(localApiUrl ? { localApiUrl } : {}),
  };
}

// --- Lifecycle -------------------------------------------------------------------------------

class StepError extends Error {
  constructor(step, message, output) {
    super(message);
    this.step = step;
    this.output = output;
  }
}

const log = (message) => {
  if (verbose() || /^(Warning|Cancelled|Dry run|Delete|Staging kept)/.test(message)) {
    console.log('[init] ' + message);
  }
};
const step = (number, title) => {
  if (verbose()) console.log('[init] Step ' + number + '/8: ' + title);
  else if (number === 3) progress(1, 3, 'Prepare project files');
  else if (number === 4) progress(2, 3, 'Install dependencies and verify the project');
  else if (number === 7) progress(3, 3, 'Save the verified project');
};

function satisfiesEngine(version) {
  const [major, minor] = version.split('.').map(Number);
  return major === 26 && minor >= 15;
}

function stepValidate(inputs, manifest) {
  step(1, 'Validate inputs and prerequisites');
  const problems = [];
  if (!satisfiesEngine(process.versions.node)) {
    problems.push(`Node.js >=26.15.0 <27 is required (running ${process.versions.node})`);
  }
  for (const [tool, toolArgs] of [
    ['git', ['--version']],
    [npmCommand, ['--version']],
  ]) {
    try {
      run(tool, toolArgs);
    } catch {
      problems.push(`${tool} is required on PATH`);
    }
  }
  const result = validateInputs(inputs);
  problems.push(...result.problems);
  const kept = Array.isArray(inputs.modules) ? inputs.modules : [];
  problems.push(...moduleSelectionProblems(manifest, kept));
  if (inputs.localApiUrl !== undefined) {
    const issue =
      typeof inputs.localApiUrl === 'string'
        ? apiUrlProblem(inputs.localApiUrl)
        : 'localApiUrl must be a URL';
    if (issue) problems.push(`localApiUrl: ${issue}`);
  }
  if (problems.length > 0) throw new StepError(1, `Invalid input:\n  - ${problems.join('\n  - ')}`);
  for (const warning of result.warnings) log(`Warning: ${warning}`);
  const removed = Object.keys(manifest.modules).filter((name) => !kept.includes(name));
  const keptLocales = inputs.locales;
  const removedLocales = SUPPORTED_LOCALES.filter((locale) => !keptLocales.includes(locale));
  return {
    kept,
    removed,
    keptLocales,
    removedLocales,
    profile: deriveProfile(manifest, kept),
  };
}

/**
 * Step 2 checks the workspace and returns the verified commit. Before step 7 applies anything,
 * the same checks run again with that commit, so an edit or commit made while init was staging is
 * never overwritten.
 */
export function verifyWorkspaceSafety(root, expectedHead) {
  const stepNumber = expectedHead === undefined ? 2 : 7;
  let head;
  try {
    head = run('git', ['rev-parse', '--verify', 'HEAD'], { cwd: root });
  } catch {
    throw new StepError(
      stepNumber,
      'This directory has no commit yet. Commit it once, then run init again:\n' +
        '  git init && git add -A && git commit -m "chore: import starter"',
    );
  }
  if (expectedHead !== undefined && head !== expectedHead) {
    throw new StepError(
      stepNumber,
      'HEAD changed during initialization; no staged files were applied.',
    );
  }
  const status = runRaw('git', ['status', '--porcelain=v1', '--untracked-files=all'], {
    cwd: root,
  });
  if (status.trim() !== '') {
    throw new StepError(
      stepNumber,
      'The working tree must be clean, including untracked files, so that nothing can be lost.\n' +
        `Commit, stash or remove these paths, then run init again:\n${status.trimEnd()}`,
    );
  }
  if (existsSync(path.join(root, MARKER_FILE))) {
    throw new StepError(stepNumber, `${MARKER_FILE} exists: this project was already initialized.`);
  }
  return head;
}

function stepStage(root, head, inputs, plan, manifest, previousIdentity) {
  step(3, 'Stage the verified commit and remove unselected modules and locales');
  return stageProject(root, head, inputs, plan, manifest, previousIdentity);
}

/**
 * Copies `head` to a temporary directory, removes unselected modules and locales and writes the
 * identity. Also used by the module matrix check (scripts/check-module-matrix.mjs).
 */
export function stageProject(
  root,
  head,
  inputs,
  plan,
  manifest,
  previousIdentity,
  { quiet = false } = {},
) {
  const note = quiet ? () => {} : log;
  const staging = mkdtempSync(path.join(tmpdir(), 'tamson-init-'));
  const project = path.join(staging, 'project');
  mkdirSync(project);
  const archive = path.join(staging, 'head.tar');
  run('git', ['archive', '--format=tar', '-o', archive, head], { cwd: root });
  run('tar', ['-xf', archive, '-C', project]);
  rmSync(archive);
  note(`Staging: ${project}`);

  for (const file of manifest.templateOnly ?? [])
    rmSync(path.join(project, file), { recursive: true, force: true });
  for (const name of plan.removed) {
    for (const file of manifest.modules[name].paths) {
      rmSync(path.join(project, file), { recursive: true, force: true });
    }
    note(`Removed module "${name}"`);
  }
  for (const locale of plan.removedLocales) {
    for (const file of walk(project)) {
      if (isLocaleCatalog(file, locale)) rmSync(path.join(project, file));
    }
    for (const file of manifest.locales?.[locale]?.paths ?? []) {
      rmSync(path.join(project, file), { recursive: true, force: true });
    }
    note(`Removed locale "${locale}"`);
  }

  const identity = {
    displayName: inputs.displayName,
    siteUrl: inputs.siteUrl,
    cookiePrefix: inputs.cookiePrefix,
  };
  const isSetupOnly = isUnder(manifest.setupOnly.paths);
  const packageNameFiles = new Set(manifest.identity?.packageNameFiles ?? []);
  const starterName = readJson(path.join(project, 'package.json')).name;
  // Setup-only files describe the starter itself (and hold marker fixtures); step 8 deletes them.
  transformTextFiles(
    project,
    (text, file) => {
      let next = applyMarkers(text, 'module', plan);
      next = applyMarkers(next, 'locale', {
        removed: plan.removedLocales,
        kept: plan.keptLocales,
      });
      next = next.split(previousIdentity.displayName).join(identity.displayName);
      if (packageNameFiles.has(file)) next = next.split(starterName).join(inputs.packageName);
      return next;
    },
    { exclude: (file) => isSetupOnly(file) || file === 'package-lock.json' },
  );

  const readmeFile = path.join(project, 'README.md');
  if (existsSync(readmeFile)) {
    writeFileSync(
      readmeFile,
      setReadmeTitle(readFileSync(readmeFile, 'utf8'), identity.displayName, inputs.description),
    );
  }
  writeJson(path.join(project, IDENTITY), identity);
  const pkgFile = path.join(project, 'package.json');
  writeJson(pkgFile, setPackageMetadata(readJson(pkgFile), inputs, plan.removed, manifest));
  const licenseFile = path.join(project, 'LICENSE');
  writeFileSync(
    licenseFile,
    setCopyright(
      readFileSync(licenseFile, 'utf8'),
      inputs.copyrightHolder,
      new Date().getFullYear(),
    ),
  );
  return { staging, project, identity };
}

async function stepDependencies(project) {
  step(4, 'Reconcile dependencies (npm install, then npm ci)');
  await runStreaming(npmCommand, ['install', '--no-audit', '--no-fund'], {
    cwd: project,
    operation: 'Resolve dependencies',
  });
  await runStreaming(npmCommand, ['ci', '--no-audit', '--no-fund'], {
    cwd: project,
    operation: 'Install locked dependencies',
  });
}

async function stepRegenerate(project) {
  // Route types come from `next typegen`, which `npm run typecheck` runs in step 6. Removing
  // tagged lines can leave formatting that Prettier would change, so format first.
  step(5, 'Format the staged sources');
  await runStreaming(npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], {
    cwd: project,
  });
}

/** Reads the staged project and returns a list of identity and locale problems. */
export function verifyStagedIdentity(project, identity, keptLocales) {
  const problems = [];
  const identityFile = path.join(project, IDENTITY);
  if (!existsSync(identityFile)) return [`${IDENTITY} is missing`];
  const written = readJson(identityFile);
  for (const [key, value] of Object.entries(identity)) {
    if (written[key] !== value) {
      problems.push(`${IDENTITY}: ${key} is ${JSON.stringify(written[key])}, expected ${value}`);
    }
  }
  const localesFile = path.join(project, 'src/core/i18n/locales.ts');
  const locales = existsSync(localesFile) ? readFileSync(localesFile, 'utf8') : '';
  const declared = locales.match(/export const locales = \[([^\]]*)\]/)?.[1] ?? '';
  const enabled = [...declared.matchAll(/'([a-z]{2})'/g)].map((match) => match[1]);
  if (enabled.join() !== keptLocales.join()) {
    problems.push(
      `locales.ts enables [${enabled.join(', ')}], expected [${keptLocales.join(', ')}]`,
    );
  }
  if (!enabled.includes(DEFAULT_LOCALE)) problems.push(`locales.ts must enable ${DEFAULT_LOCALE}`);
  for (const locale of keptLocales) {
    if (!existsSync(path.join(project, 'messages', `${locale}.json`))) {
      problems.push(`messages/${locale}.json is missing`);
    }
  }
  return problems;
}

/** Finds leftovers of removed modules and locales and of the starter identity. */
export function findResidue(
  project,
  { manifest, removed, removedLocales, previousIdentity, identity },
) {
  const isSetupOnly = isUnder(manifest.setupOnly.paths);
  const patterns = [
    ...removed.flatMap((name) =>
      (manifest.modules[name].residue ?? []).map((text) => [text, 'removed module']),
    ),
    ...removedLocales.flatMap((locale) =>
      (manifest.locales?.[locale]?.residue ?? []).map((text) => [text, 'removed locale']),
    ),
  ];
  if (identity.displayName !== previousIdentity.displayName) {
    patterns.push([previousIdentity.displayName, 'starter identity']);
  }
  if (identity.cookiePrefix !== previousIdentity.cookiePrefix) {
    patterns.push([`${previousIdentity.cookiePrefix}-session`, 'starter identity']);
    patterns.push([`${previousIdentity.cookiePrefix}-tips`, 'starter identity']);
  }
  const findings = [];
  // The lockfile names optional peers of kept packages (for example next's optional
  // @opentelemetry/api peer), so it is checked for direct dependencies instead of text.
  const lockFile = path.join(project, 'package-lock.json');
  if (existsSync(lockFile)) {
    const root = readJson(lockFile).packages?.[''] ?? {};
    const direct = { ...root.dependencies, ...root.devDependencies };
    for (const name of removed) {
      for (const dependency of manifest.modules[name].packages ?? []) {
        if (dependency in direct) {
          findings.push(`package-lock.json: "${dependency}" is still a direct dependency`);
        }
      }
    }
  }
  for (const file of walk(project)) {
    if (!isTextFile(file) || isSetupOnly(file) || file === 'package-lock.json') continue;
    const text = removeSetupBlocks(readFileSync(path.join(project, file), 'utf8'));
    for (const [pattern, kind] of patterns) {
      if (text.includes(pattern)) findings.push(`${file}: "${pattern}" (${kind})`);
    }
    for (const locale of removedLocales) {
      if (isLocaleCatalog(file, locale)) findings.push(`${file}: catalog of a removed locale`);
    }
  }
  return findings;
}

async function stepVerifyStaging(project, identity, context) {
  step(6, 'Validate the staged project');
  try {
    await runStreaming(npmCommand, ['run', 'validate'], {
      cwd: project,
      operation: 'Verify staged project',
    });
  } catch (error) {
    throw new StepError(6, 'npm run validate failed in staging', error.output);
  }
  const problems = [
    ...verifyStagedIdentity(project, identity, context.keptLocales),
    ...findResidue(project, { ...context, identity }),
  ];
  if (problems.length > 0) {
    throw new StepError(6, `Staged project checks failed:\n  - ${problems.join('\n  - ')}`);
  }
  log('validate passed; identity, locales and module removal verified');
}

async function stepApply(root, project, record) {
  step(7, 'Apply to the working tree');
  const tracked = run('git', ['ls-files', '-z'], { cwd: root }).split('\0').filter(Boolean);
  const staged = new Set(listProjectFiles(project));
  for (const file of tracked) {
    if (!staged.has(file) && existsSync(path.join(root, file))) {
      unlinkSync(path.join(root, file));
      removeEmptyParents(root, file);
    }
  }
  for (const file of staged) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(project, file), target);
    chmodSync(target, statSync(path.join(project, file)).mode);
  }
  log('Files applied; ignored local files (such as .env.local) were left in place');
  await runStreaming(npmCommand, ['ci', '--no-audit', '--no-fund'], {
    cwd: root,
    operation: 'Install project dependencies',
  });
  writeJson(path.join(root, MARKER_FILE), record);
  log(`Wrote ${MARKER_FILE}`);
}

async function stepCleanup(root, manifest) {
  step(8, 'Remove setup-only files');
  const leftovers = [];
  for (const file of manifest.setupOnly.paths) {
    try {
      rmSync(path.join(root, file), { recursive: true, force: true });
    } catch {
      leftovers.push(file);
    }
  }
  const pkgFile = path.join(root, 'package.json');
  const pkg = readJson(pkgFile);
  for (const script of manifest.setupOnly.scripts) delete pkg.scripts[script];
  writeJson(pkgFile, pkg);
  transformTextFiles(root, (text) => removeSetupBlocks(text));
  await runStreaming(npxCommand, ['prettier', '--write', '--log-level', 'warn', '.'], {
    cwd: root,
  });
  await runStreaming(npmCommand, ['run', 'lint'], { cwd: root });
  await runStreaming(npmCommand, ['run', 'typecheck'], { cwd: root });
  return leftovers;
}

function printRecovery() {
  console.error(`
[init] The working tree was clean and committed before step 7, so every change is visible
with "git status". To return to HEAD, review and run these commands yourself:

  git restore --source=HEAD --staged --worktree -- .
  git clean -nd     # preview the untracked files that would be removed
  git clean -fd     # remove them

Then run "npm run init" again.`);
}

/** Creates the local .env.local (ignored by Git) unless one exists; failures only cost a hint. */
function prepareLocalEnv(root, selectedUrl) {
  const apiUrl = selectedUrl ?? STUB_API_URL;
  const envFile = path.join(root, '.env.local');
  if (existsSync(envFile)) return { created: false, apiUrl: undefined };
  try {
    const example = readFileSync(path.join(root, '.env.example'), 'utf8');
    // Keys the example lacks (modules not kept) are ignored.
    const values = { SESSION_SECRET: newSecret(), AUTH_API_URL: apiUrl };
    const demo = selectedUrl === undefined && example.includes('AUTH_API_URL=');
    writeFileSync(envFile, (demo ? 'TAMSON_LOCAL_DEMO=1\n' : '') + createEnv(example, values), {
      flag: 'wx',
      mode: 0o600,
    });
    return { created: true, apiUrl, demo };
  } catch (error) {
    return { created: false, apiUrl: undefined, error: error.message };
  }
}

/** The commands that take a fresh project to a running app, in order. */
export function nextSteps(kept, env) {
  const localSecret = kept.includes('auth') ? ' with a generated session secret' : '';
  const lines = [
    env.created
      ? `Created .env.local${localSecret} (ignored by Git).`
      : `.env.local was not created${env.error ? ` (${env.error})` : ''}: run "npm run setup".`,
    '',
    'Next steps',
    '  nvm use                     # Node.js version from .nvmrc (or fnm use / volta)',
  ];
  if (kept.includes('auth')) {
    if (env.demo) {
      lines.push(
        '  Open /sign-in. Sign-in demo starts automatically. Use demo@example.com / demo-password.',
      );
    } else if (env.apiUrl) {
      lines.push(
        `  Sign-in uses the API at ${new URL(env.apiUrl).origin}. Start it first${env.apiUrl === LOCAL_API_URL ? ' with npm run dev in the NestJS project' : ''}.`,
      );
    } else lines.push('  Start your configured sign-in API first.');
  }
  lines.push(
    '  npm run dev                 # http://localhost:3000 or the free URL printed at startup',
    '',
  );
  lines.push('  Try /feedback and /settings.');
  if (kept.includes('uploads')) lines.push('  Open /uploads to test upload progress.');
  if (kept.includes('state')) lines.push('  Dismiss the tips on Home and reload.');
  if (kept.includes('query')) lines.push('  Check service status on Home.');
  if (kept.includes('telemetry'))
    lines.push('  Tracing stays off until you connect an OpenTelemetry collector.');
  return lines.join('\n');
}

export async function main(argv = process.argv.slice(2), { cwd = process.cwd() } = {}) {
  const args = parseArgs(argv.filter((arg) => arg !== '--verbose' && arg !== '--plain'));
  if (argv.includes('--plain')) process.env.TAMSON_PLAIN = '1';
  if (argv.includes('--verbose')) process.env.TAMSON_VERBOSE = '1';
  if (args.help) {
    console.log(
      'Usage: npm run init [-- --config <file>] [--yes] [--dry-run] [--verbose] [--plain] [--keep-staging]',
    );
    return 0;
  }
  welcome();
  const root = run('git', ['rev-parse', '--show-toplevel'], { cwd });
  const manifest = readJson(path.join(root, MANIFEST));
  const previousIdentity = readJson(path.join(root, IDENTITY));
  const prompter = args.config ? undefined : createPrompter();
  let inputs;
  try {
    inputs = args.config
      ? deriveInputs(readJson(path.resolve(cwd, args.config)))
      : await promptInputs(manifest, previousIdentity, prompter);
  } catch (error) {
    prompter?.close();
    if (!(error instanceof PromptCancelled)) throw error;
    log('Cancelled; nothing was changed.');
    return 1;
  }

  let staging;
  let applied = false;
  try {
    const plan = stepValidate(inputs, manifest);
    if (!nested() || verbose())
      console.log(
        projectSummary({
          ...inputs,
          profile: plan.profile,
          features: plan.kept.map((name) => manifest.modules[name].title),
          extras: [
            'Languages: ' + plan.keptLocales.map(languageName).join(', '),
            'Development: Next.js web app',
          ],
        }),
      );
    step(2, 'Verify workspace safety');
    const head = verifyWorkspaceSafety(root);
    if (args.dryRun) {
      log('Dry run: steps 1-2 passed; nothing was written.');
      return 0;
    }
    if (prompter && !args.yes) {
      const proceed = await prompter
        .confirm('Create the project with this plan?')
        .catch(() => false);
      if (!proceed) {
        log('Cancelled; nothing was changed.');
        return 1;
      }
    }
    prompter?.close();
    const starterPkg = readJson(path.join(root, 'package.json'));
    const staged = stepStage(root, head, inputs, plan, manifest, previousIdentity);
    staging = staged.staging;
    await stepDependencies(staged.project).catch((error) => {
      throw new StepError(4, 'Dependency reconciliation failed', error.output);
    });
    await stepRegenerate(staged.project).catch((error) => {
      throw new StepError(5, 'Formatting the staged project failed', error.output);
    });
    await stepVerifyStaging(staged.project, staged.identity, {
      manifest,
      removed: plan.removed,
      removedLocales: plan.removedLocales,
      keptLocales: plan.keptLocales,
      previousIdentity,
    });
    const record = {
      starter: manifest.starter,
      starterVersion: `${starterPkg.version}+${head.slice(0, 12)}`,
      standardsVersion: manifest.standardsVersion,
      profile: plan.profile,
      modules: plan.kept,
      locales: plan.keptLocales,
    };
    verifyWorkspaceSafety(root, head);
    applied = true;
    await stepApply(root, staged.project, record);
    applied = false;
    const leftovers = await stepCleanup(root, manifest).catch((error) => {
      console.error(
        `[init] Step 8 check failed after completion was recorded:\n${error.output ?? error.message}`,
      );
      return manifest.setupOnly.paths.filter((file) => existsSync(path.join(root, file)));
    });
    if (leftovers.length > 0) log(`Delete these setup-only files by hand: ${leftovers.join(', ')}`);
    const env = prepareLocalEnv(root, inputs.localApiUrl);
    finishSetup(inputs.displayName, plan.profile, nextSteps(plan.kept, env));
    return 0;
  } catch (error) {
    const number = error instanceof StepError ? error.step : '?';
    console.error(`\n[init] Failed at step ${number}: ${error.message}`);
    if (error.output) console.error(error.output.split('\n').slice(-40).join('\n'));
    if (applied) printRecovery();
    else
      console.error(
        '[init] The working tree was not changed. Fix the cause and run "npm run init" again.',
      );
    return 1;
  } finally {
    prompter?.close();
    if (staging && !args.keepStaging) rmSync(staging, { recursive: true, force: true });
    else if (staging) log(`Staging kept at ${staging}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
