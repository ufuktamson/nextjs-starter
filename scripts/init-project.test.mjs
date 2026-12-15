import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import {
  applyMarkers,
  deriveProfile,
  findResidue,
  isLocaleCatalog,
  main,
  moduleSelectionProblems,
  nextSteps,
  profileModules,
  removeSetupBlocks,
  setCopyright,
  setPackageMetadata,
  setReadmeTitle,
  toggleModule,
  validModuleSelections,
  verifyStagedIdentity,
  verifyWorkspaceSafety,
} from './init-project.mjs';

// Built from parts so that this file does not itself contain markers.
const MODULE = '@' + 'module';
const LOCALE = '@' + 'locale';
const SETUP_START = '@' + 'setup:start';
const SETUP_END = '@' + 'setup:end';

const STARTER = {
  displayName: 'Starter Site',
  siteUrl: 'https://example.com',
  cookiePrefix: 'starter',
};
const NEXT = {
  displayName: 'Açık Portal',
  siteUrl: 'https://portal.acme.dev',
  cookiePrefix: 'acme',
};
const MANIFEST = {
  starter: 'nextjs-starter',
  standardsVersion: 'test',
  templateOnly: [],
  setupOnly: { paths: ['scripts/init-project.mjs', 'scripts/lib'], scripts: ['init'] },
  locales: { tr: { paths: [], residue: ['Türkçe'] } },
  modules: {
    auth: {
      description: 'Auth',
      paths: ['src/features/auth'],
      packages: [],
      scripts: ['auth:stub'],
      residue: ['features/auth', 'SESSION_SECRET'],
    },
    query: {
      description: 'Query',
      paths: ['src/core/query'],
      packages: ['@tanstack/react-query'],
      scripts: [],
      residue: ['@tanstack/react-query'],
    },
  },
};

const temps = [];
const tempDir = (prefix) => {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const write = (root, file, content) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
};

describe('applyMarkers', () => {
  const source = [
    "import { a } from './a';",
    `import { Auth } from '@/features/auth'; // ${MODULE} auth`,
    `// ${MODULE} auth:start`,
    'const authOnly = 1;',
    `// ${MODULE} auth:end`,
    `  {/* ${MODULE} auth */}`,
    `AUTH_API_URL= # ${MODULE} auth`,
    `// ${MODULE} auth (the whole file belongs to the optional auth module)`,
    `| \`npm run auth:stub\` | Stub <!-- ${MODULE} auth --> |`,
    'export const keep = true;',
  ].join('\n');

  it('removes tagged lines and blocks of a removed module', () => {
    assert.equal(
      applyMarkers(source, 'module', { removed: ['auth'], kept: [] }),
      "import { a } from './a';\nexport const keep = true;",
    );
  });

  it('keeps the code of a kept module and strips only the marker comments', () => {
    assert.equal(
      applyMarkers(source, 'module', { removed: [], kept: ['auth'] }),
      [
        "import { a } from './a';",
        "import { Auth } from '@/features/auth';",
        'const authOnly = 1;',
        '',
        'AUTH_API_URL=',
        '',
        '| `npm run auth:stub` | Stub |',
        'export const keep = true;',
      ].join('\n'),
    );
  });

  it('handles locale markers independently of module markers', () => {
    const text = [
      'export const locales = [',
      "  'en',",
      `  'tr', // ${LOCALE} tr`,
      '] as const;',
      `// ${LOCALE} tr:start`,
      "test('Turkish', () => {});",
      `// ${LOCALE} tr:end`,
      `const x = 1; // ${MODULE} auth`,
    ].join('\n');
    assert.equal(
      applyMarkers(text, 'locale', { removed: ['tr'], kept: ['en'] }),
      ['export const locales = [', "  'en',", '] as const;', `const x = 1; // ${MODULE} auth`].join(
        '\n',
      ),
    );
    assert.match(applyMarkers(text, 'locale', { removed: [], kept: ['en', 'tr'] }), /^ {2}'tr',$/m);
  });

  it('does not mistake a longer name for a removed one', () => {
    const other = `const x = 1; // ${MODULE} authz`;
    assert.equal(applyMarkers(other, 'module', { removed: ['auth'], kept: [] }), other);
    assert.equal(applyMarkers('plain', 'module', { removed: ['auth'], kept: [] }), 'plain');
  });

  it('rejects an unterminated block', () => {
    assert.throws(
      () => applyMarkers(`// ${MODULE} auth:start\nx`, 'module', { removed: ['auth'], kept: [] }),
      /Unterminated/,
    );
  });
});

describe('module selections', () => {
  const starterManifest = JSON.parse(
    readFileSync(path.join(import.meta.dirname, '..', 'starter.modules.json'), 'utf8'),
  );
  // A manifest with a dependency, to cover the rule the starter's own modules do not need yet.
  const chained = {
    modules: { auth: {}, query: {}, admin: { dependsOn: ['auth', 'query'] } },
  };

  it('accepts every subset of independent modules', () => {
    const names = Object.keys(starterManifest.modules);
    const selections = validModuleSelections(starterManifest);
    assert.equal(selections.length, 2 ** names.length);
    for (const kept of selections) {
      assert.deepEqual(moduleSelectionProblems(starterManifest, kept), []);
    }
    assert.deepEqual(selections[0], []);
    assert.deepEqual(selections.at(-1), names);
  });

  it('rejects missing dependencies, unknown and repeated names with a way out', () => {
    assert.deepEqual(moduleSelectionProblems(chained, ['auth', 'admin']), [
      'Module "admin" requires "query": keep "query" too, or remove "admin"',
    ]);
    assert.deepEqual(moduleSelectionProblems(chained, ['payments']), [
      'Unknown module "payments" (modules: auth, query, admin)',
    ]);
    assert.deepEqual(moduleSelectionProblems(chained, ['auth', 'auth']), [
      'Module "auth" is listed twice',
    ]);
    assert.deepEqual(
      validModuleSelections(chained).map((kept) => kept.join()),
      ['', 'auth', 'query', 'auth,query', 'auth,query,admin'],
    );
  });
});

describe('profiles and next steps', () => {
  const starterManifest = JSON.parse(
    readFileSync(path.join(import.meta.dirname, '..', 'starter.modules.json'), 'utf8'),
  );

  it('names the recommended profile and keeps full and minimal as before', () => {
    const recommended = profileModules(starterManifest, 'recommended');
    assert.deepEqual(recommended, ['auth', 'query', 'state', 'telemetry']);
    assert.equal(deriveProfile(starterManifest, recommended), 'recommended');
    assert.equal(deriveProfile(starterManifest, Object.keys(starterManifest.modules)), 'full');
    assert.equal(deriveProfile(starterManifest, []), 'minimal');
    assert.equal(deriveProfile(starterManifest, ['query']), 'custom');
    assert.deepEqual(toggleModule(starterManifest, ['auth'], 'query', true), ['auth', 'query']);
    for (const module of Object.values(starterManifest.modules)) {
      assert.equal(typeof module.title, 'string');
      assert.equal(typeof module.recommended, 'boolean');
    }
  });

  it('lists the commands to a running app for the chosen API', () => {
    const nest = nextSteps(['auth'], { created: true, apiUrl: 'http://127.0.0.1:4000' });
    assert.match(nest, /Created \.env\.local/);
    assert.match(nest, /Sign-in uses the API at http:\/\/127\.0\.0\.1:4000/);
    const stub = nextSteps(['auth'], { created: true, demo: true });
    assert.match(stub, /demo@example.com . demo-password/);
    assert.doesNotMatch(stub, /npm run auth:stub/);
    assert.match(
      nextSteps(['uploads', 'state', 'query'], { created: true }),
      /uploads[\s\S]*tips[\s\S]*status/,
    );
    assert.doesNotMatch(nextSteps([], { created: true }), /auth:stub|Sign-in/);
    assert.doesNotMatch(nextSteps([], { created: true }), /secret/);
    assert.match(nextSteps([], { created: false }), /run "npm run setup"/);
  });
});

describe('removeSetupBlocks', () => {
  it('removes template-only blocks and keeps the rest', () => {
    const text = `a\n<!-- ${SETUP_START} -->\nstarter only\n<!-- ${SETUP_END} -->\nb`;
    assert.equal(removeSetupBlocks(text), 'a\nb');
  });

  it('rejects an unterminated block', () => {
    assert.throws(() => removeSetupBlocks(`# ${SETUP_START}\nx`), /Unterminated/);
  });
});

describe('metadata', () => {
  it('sets package metadata and removes module packages and scripts', () => {
    const pkg = {
      name: 'nextjs-starter',
      version: '0.0.0-development',
      scripts: { lint: 'eslint .', 'auth:stub': 'node x' },
      dependencies: { next: '1', '@tanstack/react-query': '1' },
    };
    const next = setPackageMetadata(
      pkg,
      { packageName: 'acme-portal', description: 'Portal.', copyrightHolder: 'Acme Ltd' },
      ['auth', 'query'],
      MANIFEST,
    );
    assert.deepEqual(next, {
      name: 'acme-portal',
      version: '0.1.0',
      description: 'Portal.',
      author: 'Acme Ltd',
      scripts: { lint: 'eslint .' },
      dependencies: { next: '1' },
    });
    assert.equal(pkg.name, 'nextjs-starter', 'input is not mutated');
  });

  it('sets the LICENSE holder and year', () => {
    const license =
      'MIT License\n\nCopyright (c) 2026 Someone Else\n\nPermission is hereby granted';
    assert.match(setCopyright(license, 'Acme Ltd', 2027), /^Copyright \(c\) 2027 Acme Ltd$/m);
    assert.ok(
      setCopyright(license, 'Acme $& Partners', 2027).includes(
        'Copyright (c) 2027 Acme $& Partners',
      ),
    );
  });

  it('sets the README title and lead paragraph', () => {
    const readme = '# Next.js Starter\n\nA starter.\nSecond line.\n\n## Quick start\n';
    assert.equal(
      setReadmeTitle(readme, 'Açık Portal', 'Portal.'),
      '# Açık Portal\n\nPortal.\n\n## Quick start\n',
    );
  });

  it('derives the profile from the kept modules', () => {
    assert.equal(deriveProfile(MANIFEST, ['auth', 'query']), 'full');
    assert.equal(deriveProfile(MANIFEST, []), 'minimal');
    assert.equal(deriveProfile(MANIFEST, ['auth']), 'custom');
  });

  it('recognizes locale catalogs only inside messages directories', () => {
    assert.equal(isLocaleCatalog('messages/tr.json', 'tr'), true);
    assert.equal(isLocaleCatalog('src/features/auth/messages/tr.json', 'tr'), true);
    assert.equal(isLocaleCatalog('src/data/tr.json', 'tr'), false);
    assert.equal(isLocaleCatalog('messages/en.json', 'tr'), false);
  });
});

function stagedFixture(identity, locales, files = {}) {
  const root = tempDir('init-staged-');
  write(root, 'site.identity.json', JSON.stringify(identity));
  write(
    root,
    'src/core/i18n/locales.ts',
    `export const locales = [${locales.map((locale) => `'${locale}'`).join(', ')}] as const;`,
  );
  for (const locale of locales) write(root, `messages/${locale}.json`, '{}');
  for (const [file, content] of Object.entries(files)) write(root, file, content);
  return root;
}

describe('verifyStagedIdentity', () => {
  it('accepts a project with the new identity and locales', () => {
    assert.deepEqual(verifyStagedIdentity(stagedFixture(NEXT, ['en']), NEXT, ['en']), []);
  });

  it('reports a wrong identity value, enabled locale or missing catalog', () => {
    const root = stagedFixture({ ...NEXT, cookiePrefix: 'starter' }, ['en', 'tr']);
    rmSync(path.join(root, 'messages/en.json'));
    const problems = verifyStagedIdentity(root, NEXT, ['en']).join('\n');
    assert.match(problems, /cookiePrefix is "starter", expected acme/);
    assert.match(problems, /locales.ts enables \[en, tr\], expected \[en\]/);
    assert.match(problems, /messages\/en.json is missing/);
  });
});

describe('findResidue', () => {
  it('finds leftovers of removed modules, locales and the starter identity', () => {
    const root = tempDir('init-residue-');
    write(root, 'src/app/features.ts', "import x from '@/features/auth';");
    write(root, 'src/app/layout.tsx', "title: 'Starter Site'");
    write(root, 'e2e/auth.spec.ts', "const COOKIE = '__Host-starter-session';");
    write(root, 'src/core/i18n/names.ts', "tr: 'Türkçe'");
    write(root, 'src/features/home/messages/tr.json', '{}');
    write(
      root,
      'README.md',
      `ok\n<!-- ${SETUP_START} -->\nSESSION_SECRET\n<!-- ${SETUP_END} -->\n`,
    );
    write(root, 'scripts/lib/inputs.mjs', 'features/auth');
    write(root, 'node_modules/x/index.js', 'features/auth');
    write(
      root,
      'package-lock.json',
      JSON.stringify({
        packages: {
          '': { dependencies: { next: '1', '@tanstack/react-query': '1' } },
          'node_modules/next': { peerDependencies: { 'features/auth': '*' } },
        },
      }),
    );
    const findings = findResidue(root, {
      manifest: MANIFEST,
      removed: ['auth', 'query'],
      removedLocales: ['tr'],
      previousIdentity: STARTER,
      identity: NEXT,
    });
    assert.deepEqual(findings.sort(), [
      'e2e/auth.spec.ts: "starter-session" (starter identity)',
      'package-lock.json: "@tanstack/react-query" is still a direct dependency',
      'src/app/features.ts: "features/auth" (removed module)',
      'src/app/layout.tsx: "Starter Site" (starter identity)',
      'src/core/i18n/names.ts: "Türkçe" (removed locale)',
      'src/features/home/messages/tr.json: catalog of a removed locale',
    ]);
  });
});

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

const commit = (root) => {
  git(root, 'add', '-A');
  git(root, '-c', 'user.name=t', '-c', 'user.email=t@t.invalid', 'commit', '--quiet', '-m', 'x');
};

function starterRepo() {
  const root = tempDir('init-repo-');
  git(root, 'init', '--quiet');
  write(root, 'starter.modules.json', JSON.stringify(MANIFEST));
  write(root, 'site.identity.json', JSON.stringify(STARTER));
  write(
    root,
    'init.json',
    JSON.stringify({
      ...NEXT,
      packageName: 'acme-portal',
      description: 'Portal.',
      copyrightHolder: 'Acme Ltd',
      locales: ['en'],
      modules: [],
    }),
  );
  return root;
}

async function runMain(root, argv) {
  const errors = [];
  const originalError = console.error;
  const originalLog = console.log;
  console.error = (...parts) => errors.push(parts.join(' '));
  console.log = () => {};
  try {
    return { code: await main(argv, { cwd: root }), errors: errors.join('\n') };
  } finally {
    console.error = originalError;
    console.log = originalLog;
  }
}

describe('main refuses unsafe or invalid runs before writing anything', () => {
  it('rejects invalid input at step 1', async () => {
    const root = starterRepo();
    write(
      root,
      'bad.json',
      JSON.stringify({
        displayName: 'x',
        locales: ['tr'],
        cookiePrefix: 'A',
        modules: ['payments'],
      }),
    );
    const { code, errors } = await runMain(root, ['--config', 'bad.json']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 1/);
    assert.match(errors, /Unknown module "payments"/);
    assert.match(errors, /locales must include "en"/);
    assert.match(errors, /cookiePrefix must be/);
    assert.match(errors, /working tree was not changed/);
  });

  it('refuses a directory without a commit', async () => {
    const root = starterRepo();
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 2: This directory has no commit yet/);
  });

  it('refuses a dirty tree, including untracked files', async () => {
    const root = starterRepo();
    commit(root);
    write(root, 'src/app/custom/page.tsx', 'export default function Page() {}');
    const before = readFileSync(path.join(root, 'site.identity.json'), 'utf8');
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /Failed at step 2: The working tree must be clean/);
    assert.match(errors, /\?\? src\/app\/custom\/page.tsx/);
    assert.equal(readFileSync(path.join(root, 'site.identity.json'), 'utf8'), before);
  });

  it('refuses an already initialized project', async () => {
    const root = starterRepo();
    write(root, '.starter-kit.json', '{}');
    commit(root);
    const { code, errors } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 1);
    assert.match(errors, /already initialized/);
  });

  it('passes steps 1-2 on a clean, committed tree in a dry run and writes nothing', async () => {
    const root = starterRepo();
    commit(root);
    const { code } = await runMain(root, ['--config', 'init.json', '--dry-run']);
    assert.equal(code, 0);
    assert.equal(git(root, 'status', '--porcelain'), '');
  });
});

describe('workspace safety before apply', () => {
  it('preserves intervening edits and rejects a different clean HEAD', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'tamson-init-safety-'));
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const commit = (message) =>
      git(
        '-c',
        'user.name=Init Test',
        '-c',
        'user.email=init@example.invalid',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-qm',
        message,
      );
    const file = path.join(root, 'example.txt');
    try {
      git('init', '-q');
      writeFileSync(file, 'original');
      git('add', 'example.txt');
      commit('initial');
      const head = verifyWorkspaceSafety(root);
      assert.equal(verifyWorkspaceSafety(root, head), head);

      writeFileSync(file, 'intervening edit');
      assert.throws(() => verifyWorkspaceSafety(root, head), /working tree must be clean/);
      assert.equal(readFileSync(file, 'utf8'), 'intervening edit');

      git('add', 'example.txt');
      commit('do not replace');
      assert.throws(() => verifyWorkspaceSafety(root, head), /HEAD changed/);
      assert.equal(readFileSync(file, 'utf8'), 'intervening edit');

      writeFileSync(path.join(root, 'fresh.txt'), 'untracked');
      assert.throws(
        () => verifyWorkspaceSafety(root, git('rev-parse', 'HEAD').trim()),
        /fresh.txt/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

/**
 * Source files that stay in a generated project. Walks the file system because these tests also
 * run inside the initializer's staging copy, which is not a Git repository.
 */
function sourceFiles(root, setupOnly) {
  const skipped = new Set([
    'node_modules',
    '.git',
    '.next',
    'coverage',
    'playwright-report',
    'test-results',
  ]);
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const file = directory ? `${directory}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name)) walk(file);
      } else if (
        /\.(?:[cm]?[jt]sx?)$/.test(file) &&
        !setupOnly.some((setup) => file === setup || file.startsWith(`${setup}/`))
      ) {
        files.push(file);
      }
    }
  };
  walk('');
  return files;
}

describe('repository locale markers', () => {
  // Found by create-tamson-app: the full profile without Turkish failed in staging because a
  // file kept by its module still imported a deleted Turkish catalog.
  it('leaves no reference to a removed locale catalog in files that stay', () => {
    const root = path.resolve(import.meta.dirname, '..');
    // Initialization strips kept locales' markers; the staged copy that keeps Turkish (where this
    // test also runs) legitimately imports tr.json, and a removed locale is a residue finding.
    const locales = readFileSync(path.join(root, 'src/core/i18n/locales.ts'), 'utf8');
    if (!locales.includes('@locale tr')) return;
    const manifest = JSON.parse(readFileSync(path.join(root, 'starter.modules.json'), 'utf8'));
    const setupOnly = manifest.setupOnly.paths;
    const files = sourceFiles(root, setupOnly);
    const leftovers = files.filter((file) => {
      const text = readFileSync(path.join(root, file), 'utf8');
      const kept = applyMarkers(text, 'locale', { removed: ['tr'], kept: ['en'] });
      return /\/tr\.json['"]/.test(kept);
    });
    assert.deepEqual(leftovers, []);
  });
});

describe('repository identity references', () => {
  // Found by create-tamson-app: the full profile with a project cookie prefix failed in staging
  // because tests hard-coded the starter's cookie and storage names.
  it('derives cookie and storage names from site.identity.json everywhere', () => {
    const root = path.resolve(import.meta.dirname, '..');
    const manifest = JSON.parse(readFileSync(path.join(root, 'starter.modules.json'), 'utf8'));
    const identity = JSON.parse(readFileSync(path.join(root, 'site.identity.json'), 'utf8'));
    const names = [`${identity.cookiePrefix}-session`, `${identity.cookiePrefix}-tips`];
    const setupOnly = manifest.setupOnly.paths;
    const files = sourceFiles(root, setupOnly);
    const hardCoded = files.filter((file) => {
      const text = readFileSync(path.join(root, file), 'utf8');
      return names.some((name) => text.includes(name));
    });
    assert.deepEqual(hardCoded, []);
  });
});
