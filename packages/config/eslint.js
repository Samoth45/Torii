// Shared ESLint flat config (ADR-001). Type-aware rules through the TypeScript project service:
// every linted .ts file must belong to the tsconfig.json of its package (tests included).
import { fileURLToPath } from 'node:url';

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import betterTailwind from 'eslint-plugin-better-tailwindcss';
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
 * Interface code (NFR-I18N-01, LANG-01): user-facing text comes from the message catalogs
 * (next-intl), never from JSX. Tests and stories are not covered.
 */
export const uiFiles = ['apps/web/src/**/*.tsx', 'packages/ui/src/**/*.tsx'];

const UI_TEXT_HINT =
  'User-facing text comes from messages/{fr,en}.json through next-intl (NFR-I18N-01).';

/** Attributes read by users or screen readers. */
const TEXT_ATTRIBUTES = ['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'label'];

/** @type {import('eslint').Linter.RulesRecord} */
export const uiTextRules = {
  'no-restricted-syntax': [
    'error',
    { selector: 'JSXText[value=/\\p{L}/u]', message: `No text in JSX. ${UI_TEXT_HINT}` },
    {
      selector: `JSXAttribute[name.name=/^(${TEXT_ATTRIBUTES.join('|')})$/] > Literal[value=/\\p{L}/u]`,
      message: `No text in a user-facing attribute. ${UI_TEXT_HINT}`,
    },
    {
      selector: 'JSXExpressionContainer > Literal[value=/\\p{L}/u]',
      message: `No text in JSX. ${UI_TEXT_HINT}`,
    },
  ],
};

/**
 * Styling (specs 7.4, UI-02): only design system classes. The Tailwind entry point removes the
 * default colors and radii, so `bg-zinc-900` or `rounded-xl` are unknown classes. Arbitrary values
 * (`bg-[#fff]`, `w-[13px]`, `bg-(--brand)`) are restricted; arbitrary variants
 * (`data-[state=open]:`, `[&_svg]:`) stay allowed. Tests and stories are covered too.
 */
export const tailwindFiles = ['apps/web/src/**/*.{ts,tsx}', 'packages/ui/src/**/*.{ts,tsx}'];

/**
 * Allow list of arbitrary values: references to the layout tokens of tokens.json, which have no
 * Tailwind utility (`w-(--panel-width)`, `h-(--topbar-height)`, `aspect-(--cover-ratio)`…).
 */
export const ALLOWED_ARBITRARY_VALUES = [
  '--topbar-height',
  '--tabbar-height',
  '--content-max',
  '--measure-text',
  '--cover-min',
  '--cover-ratio',
  '--panel-width',
];

/** `[…]` or `(…)` at the end of the utility, after any variant (`hover:`, `data-[…]:`). */
const ARBITRARY_VALUE = `^(?!.*-\\((?:${ALLOWED_ARBITRARY_VALUES.join('|')})\\)$).*[\\])](?:\\/[^:]+)?!?$`;

const uiPackage = fileURLToPath(new URL('../ui/', import.meta.url));

/**
 * Every package lints against the design system of packages/ui. `cwd` makes the plugin resolve
 * tailwindcss from packages/ui: without it, the rules turn themselves off with a mere warning in a
 * package that does not install Tailwind.
 * @type {Record<string, unknown>}
 */
export const tailwindSettings = {
  'better-tailwindcss': {
    cwd: uiPackage,
    entryPoint: `${uiPackage}src/styles/globals.css`,
  },
};

/** @type {import('eslint').Linter.RulesRecord} */
export const tailwindClassRules = {
  'better-tailwindcss/no-unknown-classes': 'error',
  'better-tailwindcss/no-restricted-classes': [
    'error',
    {
      restrict: [
        {
          pattern: ARBITRARY_VALUE,
          message:
            'No arbitrary value: use a design token class, or add a layout token to ALLOWED_ARBITRARY_VALUES (specs 7.4).',
        },
      ],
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
      '**/storybook-static/',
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
      files: uiFiles,
      ignores: ['**/*.test.tsx', '**/*.stories.tsx'],
      rules: uiTextRules,
    },
    {
      files: tailwindFiles,
      plugins: { 'better-tailwindcss': betterTailwind },
      settings: tailwindSettings,
      rules: tailwindClassRules,
    },
    {
      // Plain JavaScript config files are not part of any TypeScript project.
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
    prettier,
  );
}
