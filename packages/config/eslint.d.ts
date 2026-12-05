import type { Linter } from 'eslint';

export function createConfig(options: { tsconfigRootDir: string }): Linter.Config[];

export const pureCodeFiles: string[];

export const pureCodeRules: Linter.RulesRecord;
