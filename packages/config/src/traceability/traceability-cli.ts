// `pnpm traceability` (specs 10, D-31, ADR-026). Reads the test reports of `pnpm test` (and of
// `pnpm test:integration` when run), then:
// 1. checks that every test name starts with requirement or decision tags;
// 2. writes the global matrix (test-results/traceability.md): a warning, blocking with --strict (T-1003);
// 3. on a `task/T-xxx-…` branch, checks the task: every controlled ID needs a test added or modified
//    by the branch, and passing. Blocking.
// Options: --strict, --base <ref> (default origin/staging, or TRACEABILITY_BASE),
// --branch <name> (default GITHUB_HEAD_REF in a pull request, otherwise the current branch).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

import { taskRequirements } from './backlog.ts';
import { classifyBranch } from './branch.ts';
import { checkTags, checkTask } from './check.ts';
import { touchedTests } from './diff.ts';
import { TraceabilityError } from './errors.ts';
import { branchChanges, currentBranch } from './git.ts';
import { buildMatrix, renderMatrix, uncovered } from './matrix.ts';
import { PATHS, REPO_ROOT } from './paths.ts';
import { readReports } from './reports.ts';
import { extractRequirements, renderRequirementsJson } from './requirements.ts';
import { parseReviewFile } from './review.ts';

const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8');

const main = (): number => {
  const { values } = parseArgs({
    options: {
      strict: { type: 'boolean', default: false },
      base: { type: 'string' },
      branch: { type: 'string' },
    },
  });
  const errors: string[] = [];

  const requirements = extractRequirements(read(PATHS.requirementsMd));
  if (read(PATHS.requirementsJson) !== renderRequirementsJson(requirements)) {
    throw new TraceabilityError(`${PATHS.requirementsJson} is out of date: run pnpm requirements`);
  }
  const known = new Set(requirements.map(({ id }) => id));
  const review = parseReviewFile(JSON.parse(read(PATHS.review)) as unknown);
  const tests = readReports(REPO_ROOT);
  if (tests.length === 0) throw new TraceabilityError('no test report found: run pnpm test first');

  errors.push(...checkTags(tests, known));

  const rows = buildMatrix(requirements, tests, review);
  const matrixPath = join(REPO_ROOT, PATHS.matrix);
  mkdirSync(dirname(matrixPath), { recursive: true });
  writeFileSync(matrixPath, renderMatrix(rows));
  const missing = uncovered(rows);
  const summary = `global matrix: ${rows.length - missing.length} / ${rows.length} MVP requirements covered (${PATHS.matrix})`;
  if (missing.length > 0 && values.strict) {
    errors.push(`${summary}, not covered: ${missing.map((row) => row.id).join(', ')}`);
  } else {
    console.log(
      `${summary}${missing.length > 0 ? ', a warning until M10 (--strict from T-1003)' : ''}`,
    );
  }

  const branch = values.branch ?? (process.env.GITHUB_HEAD_REF || currentBranch(REPO_ROOT));
  const kind = classifyBranch(branch);
  if (kind.kind === 'invalid') {
    errors.push(
      `branch "${branch}": expected task/T-xxx-<slug>, task/V-xx-<slug>, fix/T-xxx-<slug>, dependabot/*, staging or main (specs 10)`,
    );
  } else if (kind.kind === 'uncontrolled') {
    console.log(`task check: branch "${branch}" is not controlled (specs 10)`);
  } else {
    const base = values.base ?? process.env.TRACEABILITY_BASE ?? 'origin/staging';
    const changes = branchChanges(REPO_ROOT, base);
    const result = checkTask({
      requirements: taskRequirements(read(PATHS.backlog), kind.taskId),
      known,
      tests,
      touched: touchedTests(tests, changes),
      changedFiles: new Set(changes.keys()),
      readFile: read,
      review,
    });
    for (const { id, tests: names } of result.covered) {
      console.log(`task check ${kind.taskId}: ${id} covered by ${names.join(' · ')}`);
    }
    errors.push(
      ...result.errors.map((error) => `task check ${kind.taskId} (against ${base}): ${error}`),
    );
  }

  for (const error of errors) console.error(`✗ ${error}`);
  return errors.length === 0 ? 0 : 1;
};

try {
  process.exitCode = main();
} catch (error) {
  if (!(error instanceof TraceabilityError)) throw error;
  console.error(`pnpm traceability: ${error.message}`);
  process.exitCode = 1;
}
