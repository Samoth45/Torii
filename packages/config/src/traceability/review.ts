// specs/review-requirements.json (specs 10): requirements verified in review, with the link to the
// review, and tests run outside ci.yml, with the workflow that runs them.
import { TraceabilityError } from './errors.ts';

export interface ReviewEntry {
  readonly id: string;
  readonly task: string;
  /** Pull request or document of the review. */
  readonly link: string;
}

export interface ExternalTest {
  readonly id: string;
  /** Full test name, tags included. */
  readonly test: string;
  /** File of the test, from the repository root. */
  readonly file: string;
  /** Workflow that runs it (`.github/workflows/…`). */
  readonly workflow: string;
}

export interface ReviewFile {
  readonly reviews: readonly ReviewEntry[];
  readonly externalTests: readonly ExternalTest[];
}

const strings = (
  value: unknown,
  keys: readonly string[],
  where: string,
): Record<string, string> => {
  if (typeof value !== 'object' || value === null)
    throw new TraceabilityError(`${where}: not an object`);
  const entry = value as Record<string, unknown>;
  for (const key of keys) {
    if (typeof entry[key] !== 'string' || entry[key] === '') {
      throw new TraceabilityError(`${where}: "${key}" must be a non-empty string`);
    }
  }
  return entry as Record<string, string>;
};

export const parseReviewFile = (json: unknown): ReviewFile => {
  const file = 'specs/review-requirements.json';
  if (typeof json !== 'object' || json === null)
    throw new TraceabilityError(`${file}: not an object`);
  const { reviews, externalTests } = json as Record<string, unknown>;
  if (!Array.isArray(reviews) || !Array.isArray(externalTests)) {
    throw new TraceabilityError(`${file}: "reviews" and "externalTests" must be arrays`);
  }
  return {
    reviews: reviews.map((entry: unknown, index) => {
      const {
        id = '',
        task = '',
        link = '',
      } = strings(entry, ['id', 'task', 'link'], `${file} reviews[${index}]`);
      return { id, task, link };
    }),
    externalTests: externalTests.map((entry: unknown, index) => {
      const fields = strings(
        entry,
        ['id', 'test', 'file', 'workflow'],
        `${file} externalTests[${index}]`,
      );
      const { id = '', test = '', file: path = '', workflow = '' } = fields;
      if (!test.includes(`[${id}]`)) {
        throw new TraceabilityError(
          `${file} externalTests[${index}]: the test name must carry [${id}]`,
        );
      }
      return { id, test, file: path, workflow };
    }),
  };
};
