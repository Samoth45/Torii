// « Exigences » line of a task in specs/backlog.md (grammar of specs 10). Any other form fails.
import { TraceabilityError } from './errors.ts';

export type TaskRequirementKind = 'controlled' | 'prepared' | 'review';

export interface TaskRequirement {
  readonly id: string;
  readonly kind: TaskRequirementKind;
  /** `ID (CAn)`: the acceptance criterion aimed at. */
  readonly criteria?: string;
}

const ID = '[A-Z]+(?:-[A-Z0-9]+)*-\\d+';
const FORMS: readonly [RegExp, TaskRequirementKind][] = [
  [new RegExp(`^(${ID})$`), 'controlled'],
  [new RegExp(`^(${ID}) \\((CA\\d+(?:, CA\\d+)*)\\)$`), 'controlled'],
  [new RegExp(`^(${ID}) \\(prép\\.\\)$`), 'prepared'],
  [new RegExp(`^(${ID}) \\(revue\\)$`), 'review'],
];
/** CTR-* constraints (`CTR-LIC-01`): ignored. */
const CONSTRAINT = /^CTR-[A-Z]+-\d+$/;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Splits on the commas that are not inside parentheses. */
const splitItems = (line: string): string[] => {
  const items: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of line) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      items.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  items.push(current.trim());
  return items;
};

const parseItem = (taskId: string, item: string): TaskRequirement | undefined => {
  if (CONSTRAINT.test(item)) return undefined;
  for (const [form, kind] of FORMS) {
    const match = form.exec(item);
    if (match) {
      const [, id = '', criteria] = match;
      return criteria === undefined ? { id, kind } : { id, kind, criteria };
    }
  }
  throw new TraceabilityError(
    `specs/backlog.md, ${taskId}: « ${item} » does not follow the grammar of the « Exigences » line (specs 10): ID, ID (CAn), ID (prép.), ID (revue) or CTR-*`,
  );
};

export const taskRequirements = (backlog: string, taskId: string): TaskRequirement[] => {
  const heading = new RegExp(`^### ${escape(taskId)} — .*$`, 'm').exec(backlog);
  if (!heading) throw new TraceabilityError(`specs/backlog.md: no task ${taskId}`);
  const rest = backlog.slice(heading.index + heading[0].length);
  const section = rest.split(/\n#{2,3} /)[0] ?? '';
  const line = /^- \*\*Exigences\*\* : (.+)$/m.exec(section);
  if (!line?.[1]) throw new TraceabilityError(`specs/backlog.md, ${taskId}: no « Exigences » line`);
  return splitItems(line[1])
    .map((item) => parseItem(taskId, item))
    .filter((item): item is TaskRequirement => item !== undefined);
};
