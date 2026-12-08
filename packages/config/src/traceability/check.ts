// Task check (specs 10, D-31): every controlled ID of the task needs at least one test named with
// it, added or modified by the branch, and passing. `(prép.)` is not controlled, `(revue)` must be
// declared in review-requirements.json. Decision tags never cover a requirement.
import type { TaskRequirement } from './backlog.ts';
import { STORY_TAGS, isStoryFile } from './reports.ts';
import type { TestCase } from './reports.ts';
import type { ReviewFile } from './review.ts';
import { parseTags } from './tags.ts';

export interface TaskCheckInput {
  readonly requirements: readonly TaskRequirement[];
  /** IDs of requirements.json. */
  readonly known: ReadonlySet<string>;
  readonly tests: readonly TestCase[];
  /** Tests added or modified by the branch. */
  readonly touched: ReadonlySet<TestCase>;
  /** Files changed by the branch, for tests run outside ci.yml. */
  readonly changedFiles: ReadonlySet<string>;
  readonly readFile: (path: string) => string;
  readonly review: ReviewFile;
}

export interface TaskCheckResult {
  readonly errors: string[];
  readonly covered: { readonly id: string; readonly tests: string[] }[];
}

const checkControlled = (id: string, input: TaskCheckInput) => {
  const tagged = input.tests.filter(
    (test) =>
      input.touched.has(test) && parseTags(test.title, input.known).requirements.includes(id),
  );
  const passing = tagged.filter((test) => test.passed);
  if (passing.length > 0) return { tests: passing.map((test) => test.title) };
  if (tagged.length > 0) {
    const list = tagged.map((test) => `${test.title} (${test.status})`).join(', ');
    return { error: `${id}: the tests added or modified for it did not pass: ${list}` };
  }
  const external = input.review.externalTests.filter(
    (entry) => entry.id === id && input.changedFiles.has(entry.file),
  );
  const present = external.filter((entry) => input.readFile(entry.file).includes(entry.test));
  if (present.length > 0) {
    return { tests: present.map((entry) => `${entry.test} (${entry.workflow})`) };
  }
  const error = `${id}: no test named with this ID was added or modified by the branch`;
  const unreported = unreportedTestFiles(id, input);
  if (unreported.length === 0) return { error };
  const hint = unreported.every(isStoryFile)
    ? 'story tests: run pnpm test-storybook first'
    : 'integration tests: run pnpm test:integration first';
  return {
    error: `${error}; ${unreported.join(', ')} carries [${id}] but is not in the test reports (${hint})`,
  };
};

const TEST_FILE = /\.(?:test|spec)\.tsx?$/;

/** Test files changed by the branch that carry the ID but are absent from every report. */
const unreportedTestFiles = (id: string, input: TaskCheckInput): string[] => {
  const reported = new Set(input.tests.map((test) => test.file));
  return [...input.changedFiles].filter((file) => {
    if (reported.has(file)) return false;
    // A story test carries the story tags implicitly (reports.ts).
    if (isStoryFile(file)) return STORY_TAGS.includes(`[${id}]`);
    if (!TEST_FILE.test(file)) return false;
    try {
      return input.readFile(file).includes(`[${id}]`);
    } catch {
      return false;
    }
  });
};

export const checkTask = (input: TaskCheckInput): TaskCheckResult => {
  const errors: string[] = [];
  const covered: TaskCheckResult['covered'] = [];
  for (const { id, kind } of input.requirements) {
    if (!input.known.has(id)) {
      errors.push(`${id}: not an MVP requirement of specs/requirements.json`);
      continue;
    }
    if (kind === 'prepared') continue;
    if (kind === 'review') {
      if (!input.review.reviews.some((entry) => entry.id === id)) {
        errors.push(
          `${id}: marked (revue) but absent from the reviews of specs/review-requirements.json`,
        );
      }
      continue;
    }
    const result = checkControlled(id, input);
    if ('error' in result) errors.push(result.error);
    else covered.push({ id, tests: result.tests });
  }
  return { errors, covered };
};

/** Every test name starts with requirement or decision tags (specs 10, ADR-026). */
export const checkTags = (tests: readonly TestCase[], known: ReadonlySet<string>): string[] =>
  tests.flatMap((test) => {
    const tags = parseTags(test.title, known);
    if (tags.unknown.length > 0) {
      return tags.unknown.map((tag) => `${test.file}: "${test.title}": unknown tag [${tag}]`);
    }
    if (tags.requirements.length === 0 && tags.decisions.length === 0) {
      return [`${test.file}: "${test.title}": no requirement or decision tag`];
    }
    return [];
  });
