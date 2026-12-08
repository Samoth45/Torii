import type { Linter } from 'eslint';

export function createConfig(options: { tsconfigRootDir: string }): Linter.Config[];

export const pureCodeFiles: string[];

export const pureCodeRules: Linter.RulesRecord;

export const uiFiles: string[];

export const uiTextRules: Linter.RulesRecord;

export const tailwindFiles: string[];

export const ALLOWED_ARBITRARY_VALUES: string[];

export const tailwindSettings: Record<string, unknown>;

export const tailwindClassRules: Linter.RulesRecord;
