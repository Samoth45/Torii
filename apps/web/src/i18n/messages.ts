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

/** Names of the ICU arguments of a message (`{count}`, `{count, plural, …}`), sorted. */
const argumentsOf = (message: string): string[] =>
  [
    ...new Set([...message.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((match) => match[1] ?? '')),
  ].sort();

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
