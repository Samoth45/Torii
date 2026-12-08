// Display rule of work titles (LANG-02, ADR-014). Pure, tested in Node.
import type { LocalPreferences } from '@torii/shared';

/** Interface language (preference `locale`, resolved). */
export type Locale = NonNullable<LocalPreferences['locale']>;

/**
 * Titles of a work known to the browser. `defaultTitle` comes from the dataset (often romaji).
 * Localized titles only when already known (work page opened, ADR-014): otherwise omit them.
 */
export type WorkTitles = {
  readonly defaultTitle: string;
  readonly englishTitle?: string | null;
  readonly frenchTitle?: string | null;
};

export type ResolvedWorkTitle = {
  /** Title in the interface language if known, otherwise the default title. */
  readonly main: string;
  /** Default title shown under it, null when identical to the main title. */
  readonly secondary: string | null;
};

const known = (title: string | null | undefined): string | null => {
  const trimmed = title?.trim();
  return trimmed ? trimmed : null;
};

/**
 * LANG-02: French interface → French, else English, else default title. English interface →
 * English, else default title. The default title is shown too, unless identical. The native title
 * is never shown.
 */
export function resolveWorkTitle(titles: WorkTitles, locale: Locale): ResolvedWorkTitle {
  const defaultTitle = titles.defaultTitle.trim();
  const localized =
    locale === 'fr'
      ? (known(titles.frenchTitle) ?? known(titles.englishTitle))
      : known(titles.englishTitle);
  const main = localized ?? defaultTitle;
  return { main, secondary: main === defaultTitle ? null : defaultTitle };
}
