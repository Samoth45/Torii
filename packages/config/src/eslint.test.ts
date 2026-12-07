// Pure code rule (specs 6.2): global calls that dependency-cruiser cannot see.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

import betterTailwind from 'eslint-plugin-better-tailwindcss';

import {
  ALLOWED_ARBITRARY_VALUES,
  pureCodeRules,
  tailwindClassRules,
  tailwindSettings,
  uiTextRules,
} from '../eslint.js';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

/** `line: rule` reported by the pure code rules on a snippet. */
const lint = (code: string): string[] =>
  new Linter()
    .verify(
      code,
      [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, rules: pureCodeRules }],
      'use-case.ts',
    )
    .map(({ line, ruleId }) => `${line}: ${ruleId}`);

/** Whether the repo ESLint config applies the pure code rules to a file. */
const isPureCode = async (file: string): Promise<boolean> => {
  const config = await new ESLint({ cwd: repoRoot }).calculateConfigForFile(file);
  return config?.rules?.['no-restricted-globals'] !== undefined;
};

describe('pure code rule', () => {
  it('[NFR-MAINT-04] pure code cannot call global time, randomness, network or process', () => {
    expect(
      lint(`
        export const run = async () => [
          await fetch('https://example.org'),
          await globalThis.fetch('https://example.org'),
          process.env.TOKEN,
          Date.now(),
          new Date(),
          Date(),
          Math.random(),
        ];
      `),
    ).toEqual([
      '3: no-restricted-globals',
      '4: no-restricted-properties',
      '5: no-restricted-globals',
      '6: no-restricted-properties',
      '7: no-restricted-syntax',
      '8: no-restricted-syntax',
      '9: no-restricted-properties',
    ]);
  });

  it('[NFR-MAINT-04] pure code may build dates from a value', () => {
    expect(lint(`export const at = (clock: { now(): number }) => new Date(clock.now());`)).toEqual(
      [],
    );
  });

  it('[NFR-MAINT-04] pure code rule covers domain and use cases only', async () => {
    expect(await isPureCode('packages/domain/src/merge.ts')).toBe(true);
    expect(await isPureCode('apps/api/src/sync/application/commands/push.ts')).toBe(true);
    expect(await isPureCode('apps/jobs/src/dataset-import/application/run.ts')).toBe(true);
    expect(await isPureCode('apps/api/src/sync/infrastructure/adapter.ts')).toBe(false);
    expect(await isPureCode('apps/jobs/src/dataset-import/infrastructure/load.ts')).toBe(false);
    expect(await isPureCode('packages/domain/src/merge.test.ts')).toBe(false);
  });
});

/** `line: rule` reported by the interface text rule on a TSX snippet. */
const lintUi = (code: string): string[] =>
  new Linter()
    .verify(
      code,
      [
        {
          files: ['**/*.tsx'],
          languageOptions: {
            parser: tseslint.parser,
            parserOptions: { ecmaFeatures: { jsx: true } },
          },
          rules: uiTextRules,
        },
      ],
      'screen.tsx',
    )
    .map(({ line, ruleId }) => `${line}: ${ruleId}`);

/** Whether the repo ESLint config applies the interface text rule to a file. */
const isUiCode = async (file: string): Promise<boolean> => {
  const config = await new ESLint({ cwd: repoRoot }).calculateConfigForFile(file);
  return config?.rules?.['no-restricted-syntax'] !== undefined;
};

describe('interface text rule', () => {
  it('[NFR-I18N-01] interface code cannot hard-code user-facing text', () => {
    expect(
      lintUi(`
        export const Screen = ({ t }: { t: (key: string) => string }) => (
          <main>
            Ma liste
            <img alt="Couverture" src="/a.jpg" />
            <button aria-label="Close">{'Fermer'}</button>
            <p>{t('list.title')}</p>
            <p>{42} · {'·'}</p>
            <input type="text" className="field" />
          </main>
        );
      `),
    ).toEqual([
      '3: no-restricted-syntax',
      '5: no-restricted-syntax',
      '6: no-restricted-syntax',
      '6: no-restricted-syntax',
    ]);
  });

  it('[NFR-I18N-01] interface text rule covers app and UI components, not tests or stories', async () => {
    expect(await isUiCode('apps/web/src/app/layout.tsx')).toBe(true);
    expect(await isUiCode('packages/ui/src/components/card.tsx')).toBe(true);
    expect(await isUiCode('packages/ui/src/components/card.stories.tsx')).toBe(false);
    expect(await isUiCode('apps/web/src/app/page.test.tsx')).toBe(false);
    expect(await isUiCode('apps/web/src/proxy.ts')).toBe(false);
  });
});

/** `line: rule` reported by the Tailwind class rules (specs 7.4) on a TSX snippet. */
const lintClasses = (code: string): string[] =>
  new Linter()
    .verify(
      code,
      [
        {
          files: ['**/*.tsx'],
          languageOptions: {
            parser: tseslint.parser,
            parserOptions: { ecmaFeatures: { jsx: true } },
          },
          plugins: { 'better-tailwindcss': betterTailwind },
          settings: tailwindSettings,
          rules: tailwindClassRules,
        },
      ],
      'component.tsx',
    )
    .map(({ line, ruleId }) => `${line}: ${ruleId?.replace('better-tailwindcss/', '') ?? 'fatal'}`);

/** Whether the repo ESLint config applies the Tailwind class rules to a file. */
const hasClassRules = async (file: string): Promise<boolean> => {
  const config = await new ESLint({ cwd: repoRoot }).calculateConfigForFile(file);
  return config?.rules?.['better-tailwindcss/no-unknown-classes'] !== undefined;
};

describe('Tailwind class rules', () => {
  it('[UI-02] lint rejects default colors, default radii and arbitrary values', () => {
    expect(
      lintClasses(`
        export const Card = () => (
          <div>
            <p className="bg-zinc-900" />
            <p className="text-red-500 hover:bg-slate-100" />
            <p className="rounded-xl" />
            <p className="rounded" />
            <p className="bg-[#d63a1f]" />
            <p className="w-[13px]" />
            <p className="[mask-type:luminance]" />
            <p className="bg-(--brand)" />
          </div>
        );
      `),
    ).toEqual([
      '4: no-unknown-classes',
      '5: no-unknown-classes',
      '5: no-unknown-classes',
      '6: no-unknown-classes',
      '7: no-unknown-classes',
      '8: no-restricted-classes',
      '9: no-restricted-classes',
      '10: no-restricted-classes',
      '11: no-restricted-classes',
    ]);
  });

  it('[UI-02] lint accepts design system classes, arbitrary variants and allowed layout tokens', () => {
    expect(
      lintClasses(`
        import { cn } from './utils';
        export const Card = ({ open }: { open: boolean }) => (
          <div className="bg-surface-2 text-brand-text text-h1 rounded-md p-4 shadow-popover">
            <p className={cn('bg-brand text-on-brand hover:bg-brand-hover', open && 'bg-accent')} />
            <p className="text-status-completed text-body-strong border-border rounded-full" />
            <p className="data-[state=open]:bg-brand-soft [&_svg]:size-4 bg-brand/50" />
            <p className="w-(--panel-width) h-(--topbar-height) max-w-(--content-max)" />
          </div>
        );
      `),
    ).toEqual([]);
  });

  it('[UI-02] allowed arbitrary values are layout tokens of the design system', () => {
    const tokens = JSON.parse(
      readFileSync(`${repoRoot}packages/ui/tokens/tokens.json`, 'utf8'),
    ) as { layout: { tokens: { name: string }[] } };
    const layout = tokens.layout.tokens.map(({ name }) => `--${name}`);

    expect(ALLOWED_ARBITRARY_VALUES.filter((name) => !layout.includes(name))).toEqual([]);
  });

  it('[UI-02] Tailwind class rules cover app and UI code, stories included', async () => {
    expect(await hasClassRules('packages/ui/src/components/card.tsx')).toBe(true);
    expect(await hasClassRules('packages/ui/src/components/card.stories.tsx')).toBe(true);
    expect(await hasClassRules('packages/ui/src/lib/variants.ts')).toBe(true);
    expect(await hasClassRules('apps/web/src/app/page.tsx')).toBe(true);
    expect(await hasClassRules('apps/api/src/main.ts')).toBe(false);
  });
});
