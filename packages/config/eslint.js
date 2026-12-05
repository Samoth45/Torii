// Shared ESLint flat config (ADR-001). Type-aware rules through the TypeScript project service:
// every linted .ts file must belong to the tsconfig.json of its package (tests included).
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Pure code (packages/domain, use cases in application/ of the API and the jobs) takes time,
 * randomness, network and environment through ports, never from globals (NFR-MAINT-04, specs 6.2).
 * dependency-cruiser cannot see these calls: they are not imports. Tests are not covered.
 */
export const pureCodeFiles = [
  'packages/domain/src/**/*.{ts,tsx}',
  'apps/api/src/*/application/**/*.{ts,tsx}',
  'apps/jobs/src/*/application/**/*.{ts,tsx}',
];

const PORT_HINT = 'Pure code gets it through a port (Clock, HTTP source, config) (specs 6.2).';

/** @type {import('eslint').Linter.RulesRecord} */
export const pureCodeRules = {
  'no-restricted-globals': [
    'error',
    { name: 'fetch', message: `No global fetch. ${PORT_HINT}` },
    { name: 'process', message: `No process. ${PORT_HINT}` },
  ],
  'no-restricted-properties': [
    'error',
    { object: 'Date', property: 'now', message: `No Date.now(). ${PORT_HINT}` },
    { object: 'Math', property: 'random', message: `No Math.random(). ${PORT_HINT}` },
    { object: 'globalThis', property: 'fetch', message: `No global fetch. ${PORT_HINT}` },
    { object: 'globalThis', property: 'process', message: `No process. ${PORT_HINT}` },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "NewExpression[callee.name='Date'][arguments.length=0]",
      message: `No new Date() without argument. ${PORT_HINT}`,
    },
    {
      selector: "CallExpression[callee.name='Date']",
      message: `No Date() call. ${PORT_HINT}`,
    },
  ],
};

/**
 * @param {{ tsconfigRootDir: string }} options
 */
export function createConfig({ tsconfigRootDir }) {
  return defineConfig(
    globalIgnores([
      '**/node_modules/',
      '**/dist/',
      '**/coverage/',
      '**/.turbo/',
      '**/.next/',
      'specs/',
      'docs/',
      'design/',
      // Dependency rule violations, checked by dependency-cruiser only (T-102)
      'packages/config/dependency-cruiser/fixtures/',
    ]),
    js.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    {
      languageOptions: {
        globals: { ...globals.node },
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': 'error',
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
      },
    },
    {
      files: pureCodeFiles,
      ignores: ['**/*.test.ts', '**/*.test.tsx'],
      rules: pureCodeRules,
    },
    {
      // Plain JavaScript config files are not part of any TypeScript project.
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
    prettier,
  );
}
