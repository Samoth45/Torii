// Adapter of the AnimeListsSource port: `anime-list-master.xml` of Anime-Lists/anime-lists, branch
// `master` (D-41, V-03 § 15). Downloaded in memory at each run, never written to disk, the
// repository or an artifact (no licence, V-03 § 14.4). Only 5 attributes of `<anime>` are read.
import { createHash } from 'node:crypto';

import type {
  AnimeListsEntry,
  AnimeListsFile,
  AnimeListsSource,
  SourceResult,
  TmdbMappingErrorCode,
} from '../application/ports.js';

export const ANIME_LISTS_URL =
  'https://raw.githubusercontent.com/Anime-Lists/anime-lists/master/anime-list-master.xml';

export interface AnimeListsXmlSourceOptions {
  readonly fetch: typeof fetch;
  readonly userAgent: string;
  readonly url?: string;
}

const ANIME_TAG = /<anime\s([^>]*)>/g;
const ATTRIBUTE = /([a-zA-Z_:][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;

const attributesOf = (text: string): Map<string, string> => {
  const attributes = new Map<string, string>();
  for (const match of text.matchAll(ATTRIBUTE))
    attributes.set(match[1] ?? '', (match[3] ?? match[4] ?? '').trim());
  return attributes;
};

const integers = (text: string | undefined): number[] =>
  (text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^\d+$/.test(part))
    .map(Number);

/** The `<anime>` start tags of the file; every other element and attribute is ignored. */
export const parseAnimeLists = (xml: string): AnimeListsEntry[] => {
  const entries: AnimeListsEntry[] = [];
  for (const match of xml.matchAll(ANIME_TAG)) {
    const attributes = attributesOf(match[1] ?? '');
    const anidbId = attributes.get('anidbid') ?? '';
    if (!/^\d+$/.test(anidbId)) continue;
    entries.push({
      anidbId,
      tmdbTv: integers(attributes.get('tmdbtv'))[0] ?? null,
      tmdbSeason: attributes.get('tmdbseason') ?? '',
      tmdbOffset: attributes.get('tmdboffset') ?? '',
      tmdbMovies: integers(attributes.get('tmdbid')),
    });
  }
  return entries;
};

export class AnimeListsXmlSource implements AnimeListsSource {
  constructor(private readonly options: AnimeListsXmlSourceOptions) {}

  async read(): Promise<SourceResult<AnimeListsFile, TmdbMappingErrorCode>> {
    try {
      const response = await this.options.fetch(this.options.url ?? ANIME_LISTS_URL, {
        headers: { 'User-Agent': this.options.userAgent },
      });
      if (!response.ok) return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
      const bytes = Buffer.from(await response.arrayBuffer());
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      // A file cut short has no closing root: not read in full.
      if (!xml.trimEnd().endsWith('</anime-list>'))
        return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
      return {
        ok: true,
        value: {
          sha256: createHash('sha256').update(bytes).digest('hex'),
          entries: parseAnimeLists(xml),
        },
      };
    } catch {
      return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
    }
  }
}
