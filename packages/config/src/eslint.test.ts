// Pure code rule (specs 6.2): global calls that dependency-cruiser cannot see.
import { fileURLToPath } from 'node:url';

import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

import { pureCodeRules } from '../eslint.js';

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
