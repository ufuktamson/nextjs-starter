// @ts-check
// ESLint 10 flat config without eslint-config-next (docs/adr/0001-eslint-10-flat-config-without-eslint-config-next.md).
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Next.js inlines NEXT_PUBLIC_* only for static member access; keep every read in that form. */
const envAccessRules = {
  'no-restricted-syntax': [
    'error',
    {
      selector:
        "MemberExpression[computed=true][object.type='MemberExpression'][object.object.name='process'][object.property.name='env']",
      message: 'Read environment variables as static members (process.env.NAME).',
    },
    {
      selector:
        "VariableDeclarator[id.type='ObjectPattern'][init.type='MemberExpression'][init.object.name='process'][init.property.name='env']",
      message: 'Do not destructure process.env; read each variable as a static member.',
    },
    {
      selector:
        "SpreadElement[argument.type='MemberExpression'][argument.object.name='process'][argument.property.name='env']",
      message: 'Do not spread process.env; read each variable as a static member.',
    },
  ],
};

const noEnvOutsideConfig = {
  'no-restricted-properties': [
    'error',
    {
      object: 'process',
      property: 'env',
      message:
        'Read environment variables only in src/core/config or a module config.ts, then import the validated value.',
    },
  ],
};

/** @param {string[]} patterns @param {string} message */
const restrictImports = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }],
});

export default defineConfig(
  globalIgnores([
    'node_modules/',
    '.next/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    'next-env.d.ts',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { '@next/next': nextPlugin, 'react-hooks': reactHooks },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...reactHooks.configs['recommended-latest'].rules,
      ...envAccessRules,
      ...noEnvOutsideConfig,
      'no-console': 'error',
    },
  },
  {
    // Config modules are the only readers of process.env.
    files: ['src/core/config/**/*.ts', 'src/core/*/config.ts', 'src/features/*/config.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    // A literal process.env.NEXT_RUNTIME check lets Next.js drop Node-only code from the Edge build.
    files: ['src/instrumentation.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    files: ['src/core/logging/logger.ts', 'src/core/config/startup.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // shadcn/ui source is vendored as generated; keep upstream code close to the registry.
    files: ['src/core/ui/*.tsx'],
    rules: { '@typescript-eslint/prefer-nullish-coalescing': 'off' },
  },
  // Layer boundaries (ADR-0005): app -> features -> core.
  {
    files: ['src/core/**/*.{ts,tsx}'],
    rules: restrictImports(
      ['@/features/*', '@/app/*', '**/features/**', '**/app/**'],
      'core must not import features or the composition root.',
    ),
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: restrictImports(
      ['@/app/*', '**/app/**', '@/features/*/*'],
      'Features import core, never the composition root; other features only through their public index.',
    ),
  },
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/proxy.ts', 'src/instrumentation*.ts'],
    rules: restrictImports(
      ['@/features/*/*', '!@/features/*/server', '!@/features/*/config'],
      'Import a feature through its public index (src/features/<name>/index.ts), its server entry (src/features/<name>/server) or its config.',
    ),
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**', 'e2e/**', '*.config.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/unbound-method': 'off',
      // Tests and tool configs run in Node.js, where process.env is read directly.
      'no-restricted-properties': 'off',
      'no-restricted-syntax': 'off',
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
);
