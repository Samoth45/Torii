// Git commands of `pnpm traceability`. Read-only.
import { execFileSync } from 'node:child_process';

import { TraceabilityError } from './errors.ts';
import { parseUnifiedDiff } from './diff.ts';
import type { FileChanges } from './diff.ts';

const git = (repoRoot: string, args: readonly string[]): string => {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    throw new TraceabilityError(`git ${args.join(' ')} failed: ${reason}`);
  }
};

export const currentBranch = (repoRoot: string): string =>
  git(repoRoot, ['branch', '--show-current']).trim();

/**
 * Changes of the branch: committed since the merge base with `base`, staged, unstaged, and
 * untracked files (whole file). Same result in CI and before a commit.
 */
export const branchChanges = (repoRoot: string, base: string): FileChanges => {
  const mergeBase = git(repoRoot, ['merge-base', base, 'HEAD']).trim();
  const changes = new Map<string, ReadonlySet<number> | 'all'>(
    parseUnifiedDiff(
      git(repoRoot, ['diff', '--unified=0', '--no-color', '--no-ext-diff', mergeBase]),
    ),
  );
  const untracked = git(repoRoot, ['ls-files', '--others', '--exclude-standard']).split('\n');
  for (const file of untracked) if (file !== '') changes.set(file, 'all');
  return changes;
};
