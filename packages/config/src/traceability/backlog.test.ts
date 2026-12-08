import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { taskRequirements } from './backlog.ts';
import { classifyBranch } from './branch.ts';
import { TraceabilityError } from './errors.ts';

const backlog = readFileSync(join(import.meta.dirname, 'fixtures', 'backlog.md'), 'utf8');

describe('requirements line of a task', () => {
  it('[NFR-MAINT-01] reads the grammar of specs 10', () => {
    expect(taskRequirements(backlog, 'T-001')).toEqual([
      { id: 'CAT-01', kind: 'controlled' },
      { id: 'NFR-SEC-01', kind: 'controlled', criteria: 'CA2' },
      { id: 'NFR-MAINT-01', kind: 'prepared' },
      { id: 'CAT-02', kind: 'review' },
    ]);
  });

  it('[NFR-MAINT-01] requirements line with an unknown form fails', () => {
    expect(() => taskRequirements(backlog, 'T-002')).toThrow(TraceabilityError);
    expect(() => taskRequirements(backlog, 'T-002')).toThrow(/CAT-01 \(à voir\)/);
    expect(() => taskRequirements(backlog, 'T-004')).toThrow(/Exigences/);
    expect(() => taskRequirements(backlog, 'T-404')).toThrow(/T-404/);
  });
});

describe('branch name', () => {
  it('[NFR-MAINT-01] finds the task of task/T-xxx branches and skips the uncontrolled ones', () => {
    expect(classifyBranch('task/T-108-traceability')).toEqual({ kind: 'task', taskId: 'T-108' });
    expect(classifyBranch('task/T-1003-launch')).toEqual({ kind: 'task', taskId: 'T-1003' });
    for (const name of [
      'task/V-07-mangadex',
      'fix/T-109-nestjs-entrypoint',
      'dependabot/npm_and_yarn/next-16.6.0',
      'staging',
      'main',
    ]) {
      expect(classifyBranch(name)).toEqual({ kind: 'uncontrolled' });
    }
    for (const name of [
      'feature/login',
      'task/T-108',
      'task/t-108-x',
      'fix-ci',
      'fix/login',
      'fix/T-109',
      'fix/V-07-x',
      '',
    ]) {
      expect(classifyBranch(name)).toEqual({ kind: 'invalid' });
    }
  });
});
