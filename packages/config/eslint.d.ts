import type { Linter } from 'eslint';

export function createConfig(options: { tsconfigRootDir: string }): Linter.Config[];
