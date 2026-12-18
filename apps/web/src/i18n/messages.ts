// Message catalogs (NFR-I18N-01): `apps/web/messages/{fr,en}.json`. Adding a language only takes a
// new catalog and its entry in `locales`. Error codes are translated under `errors.<CODE>` (specs 4.2).
import type { AbstractIntlMessages, Messages } from 'next-intl';

import type { Locale } from './locales';

const catalogs: Record<Locale, () => Promise<{ default: Messages }>> = {
  fr: () => import('../../messages/fr.json'),
  en: () => import('../../messages/en.json'),
};

export const loadMessages = async (locale: Locale): Promise<Messages> =>
  (await catalogs[locale]()).default;

/** Leaf values of a catalog by dotted key. */
const leaves = (messages: AbstractIntlMessages, prefix = ''): [string, string][] =>
  Object.entries(messages).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[`${prefix}${key}`, value]] : leaves(value, `${prefix}${key}.`),
  );

export const messageKeys = (messages: AbstractIntlMessages): string[] =>
  leaves(messages).map(([key]) => key);

const IDENTIFIER = /^\s*([A-Za-z_]\w*)\s*/;
const BRANCH_KEY = /^\s*(offset:\s*\d+\s+)?(=?[^\s{}]+)\s*\{/;

/** Index of the `}` closing the brace before `start`, skipping nested braces. */
const skipBlock = (message: string, start: number): number => {
  let depth = 1;
  for (let index = start; index < message.length; index += 1) {
    if (message[index] === '{') depth += 1;
    if (message[index] === '}') depth -= 1;
    if (depth === 0) return index + 1;
  }
  return message.length;
};

/**
 * Reads the ICU argument after `{` at `start` and returns the index after its closing `}`. The
 * branches of `select` and `plural` (`tv {Série TV}`) are messages: their own arguments count,
 * their texts do not.
 */
const readArgument = (message: string, start: number, names: Set<string>): number => {
  const name = IDENTIFIER.exec(message.slice(start));
  if (name === null) return skipBlock(message, start);
  names.add(name[1] ?? '');
  let index = start + name[0].length;
  if (message[index] !== ',') return skipBlock(message, index);
  const type = IDENTIFIER.exec(message.slice(index + 1));
  index += 1 + (type?.[0].length ?? 0);
  if (!['select', 'plural', 'selectordinal'].includes(type?.[1] ?? '')) {
    return skipBlock(message, index);
  }
  index += 1; // the `,` before the branches
  for (;;) {
    const branch = BRANCH_KEY.exec(message.slice(index));
    if (branch === null) return skipBlock(message, index);
    index = readMessage(message, index + branch[0].length, names) + 1;
  }
};

/** Reads a message up to its unmatched `}` (or the end) and returns that index. */
const readMessage = (message: string, start: number, names: Set<string>): number => {
  let index = start;
  while (index < message.length && message[index] !== '}') {
    index = message[index] === '{' ? readArgument(message, index + 1, names) : index + 1;
  }
  return index;
};

/** Names of the ICU arguments of a message (`{count}`, `{count, plural, …}`), sorted. */
const argumentsOf = (message: string): string[] => {
  const names = new Set<string>();
  readMessage(message, 0, names);
  return [...names].sort();
};

/**
 * Problems between catalogs: a key missing in one language, an empty text, or a message whose
 * arguments differ between languages. Empty when the catalogs match.
 */
export const findCatalogProblems = (
  catalogs: Readonly<Record<string, AbstractIntlMessages | undefined>>,
): string[] => {
  const entries = Object.entries(catalogs).map(
    ([locale, messages]) => [locale, new Map(leaves(messages ?? {}))] as const,
  );
  const allKeys = [...new Set(entries.flatMap(([, messages]) => [...messages.keys()]))];
  const problems: string[] = [];
  for (const [locale, messages] of entries) {
    for (const key of allKeys) if (!messages.has(key)) problems.push(`${locale}: missing ${key}`);
  }
  for (const [locale, messages] of entries) {
    for (const [key, value] of messages)
      if (value.trim() === '') problems.push(`${locale}: empty ${key}`);
  }
  for (const key of allKeys) {
    const signatures = entries
      .filter(([, messages]) => messages.has(key))
      .map(([locale, messages]) => [locale, argumentsOf(messages.get(key) ?? '').join(', ')]);
    if (new Set(signatures.map(([, args]) => args)).size > 1) {
      const detail = signatures.map(([locale, args]) => `${locale}: ${args}`).join(', ');
      problems.push(`${key}: arguments differ (${detail})`);
    }
  }
  return problems;
};
