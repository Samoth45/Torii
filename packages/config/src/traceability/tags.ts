// Tags at the start of a test name (specs 10): `[SYNC-05][LIST-04] …`. Requirement IDs count;
// decision tags `[D-xx]` and `[ADR-xxx]` are recognised and ignored; anything else is unknown.
export interface TestTags {
  readonly requirements: string[];
  readonly decisions: string[];
  readonly unknown: string[];
}

const LEADING_TAGS = /^((?:\[[^\]\s]+\])+)/;
const DECISION = /^(?:D-\d+|ADR-\d{3})$/;

export const parseTags = (title: string, known: ReadonlySet<string>): TestTags => {
  const tags = [...(LEADING_TAGS.exec(title)?.[1] ?? '').matchAll(/\[([^\]]+)\]/g)].map(
    (match) => match[1] ?? '',
  );
  return {
    requirements: tags.filter((tag) => known.has(tag)),
    decisions: tags.filter((tag) => DECISION.test(tag)),
    unknown: tags.filter((tag) => !known.has(tag) && !DECISION.test(tag)),
  };
};
