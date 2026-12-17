// GET /anime/:id/enrichment (specs 4.3, ADR-014, T-307): what the Jikan v4 source adds to an anime
// of the catalog, read on demand and cached (ADR-015). Never blocking: a block the source cannot
// give is null, and the page renders without it (CAT-07 CA1, SRC-04, LANG-02 CA3).
import { err, ok } from '@torii/shared';
import type {
  AnimeEnrichment,
  AnimeEnrichmentQuery as AnimeEnrichmentOptions,
  Attribution,
  EnrichmentBlock,
  InterfaceLocale,
  Result,
  TypedRelation,
} from '@torii/shared';

import type { AnimeEnrichmentSource, SourceRelation } from '../../sources/index.js';
import { refKey } from './anime-enrichment.sql.js';
import type { AnimeEnrichmentWorks, RelationTarget } from './anime-enrichment.sql.js';

export interface AnimeEnrichmentView {
  readonly enrichment: AnimeEnrichment;
  /** False when the source failed: the CDN must not keep the answer (NFR-RES-01). */
  readonly complete: boolean;
}

const EMPTY: AnimeEnrichment = {
  titles: null,
  synopsis: null,
  bannerUrl: null,
  typedRelations: null,
  characters: null,
  staff: null,
  availability: null,
  attributions: [],
};

/**
 * LANG-03: the synopsis in the interface language, otherwise in the other one, with its language.
 * Jikan gives English only; the French one comes from TMDB (T-308).
 */
export const synopsisFor = (
  locale: InterfaceLocale,
  synopses: Partial<Record<InterfaceLocale, string>>,
): AnimeEnrichment['synopsis'] => {
  const other: InterfaceLocale = locale === 'fr' ? 'en' : 'fr';
  for (const language of [locale, other]) {
    const text = synopses[language];
    if (text !== undefined) return { text, language };
  }
  return null;
};

/**
 * Typed relations (CAT-04): linked to a catalog work when the MyAnimeList id is known, without a
 * link otherwise (CA2). Excluded works are left out (SRC-05), erotic ones without `erotica`
 * (DISC-07), as in `GET /anime/:id`; so is the work itself. A manga links only through its
 * MangaDex id, the key of its page.
 */
const typedRelations = (
  workId: string,
  relations: readonly SourceRelation[],
  targets: ReadonlyMap<string, RelationTarget>,
  erotica: boolean,
): TypedRelation[] => {
  const seen = new Set<string>();
  return relations.flatMap((relation): TypedRelation[] => {
    const key = `${relation.type}:${refKey(relation)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const base = { type: relation.type, mediaType: relation.mediaType, name: relation.name };
    const target = targets.get(refKey(relation));
    if (target === undefined) return [{ ...base, workId: null }];
    if (target.state === 'excluded' || target.workId === workId) return [];
    if (target.contentRating === 'erotica' && !erotica) return [];
    if (relation.mediaType === 'anime') return [{ ...base, workId: target.workId }];
    return target.mangadexId === null
      ? [{ ...base, workId: null }]
      : [{ ...base, workId: target.workId, mangadexId: target.mangadexId }];
  });
};

export class AnimeEnrichmentQuery {
  constructor(
    private readonly source: AnimeEnrichmentSource,
    private readonly works: AnimeEnrichmentWorks,
  ) {}

  async execute(
    id: string,
    options: AnimeEnrichmentOptions,
  ): Promise<Result<AnimeEnrichmentView, 'WORK_NOT_FOUND'>> {
    const anime = await this.works.animeOf(id);
    if (anime === null || anime.state === 'excluded') return err('WORK_NOT_FOUND');
    if (anime.malId === null || !this.source.enabled) {
      return ok({ enrichment: EMPTY, complete: true });
    }

    const parts = await this.source.enrichment(anime.malId);
    const record = 'error' in parts.anime ? null : parts.anime.value;
    const characters = 'error' in parts.characters ? null : parts.characters.value;
    const staff = 'error' in parts.staff ? null : parts.staff.value;
    const complete = !(
      'error' in parts.anime ||
      'error' in parts.characters ||
      'error' in parts.staff
    );

    const targets =
      record === null || record.relations.length === 0
        ? new Map<string, RelationTarget>()
        : await this.works.targetsOf(record.relations);
    const enrichment: AnimeEnrichment = {
      ...EMPTY,
      titles: record === null ? null : { ...record.titles },
      synopsis:
        record?.synopsis === null || record === null
          ? null
          : synopsisFor(options.locale, { en: record.synopsis }),
      typedRelations:
        record === null ? null : typedRelations(id, record.relations, targets, options.erotica),
      characters: characters === null ? null : [...characters],
      staff: staff === null ? null : [...staff],
    };
    const blocks = (
      ['titles', 'synopsis', 'typedRelations', 'characters', 'staff'] as const
    ).filter((block): block is EnrichmentBlock => enrichment[block] !== null);
    const attributions: Attribution[] =
      blocks.length === 0 ? [] : [{ source: 'myanimelist', via: 'tenrai', blocks }];
    return ok({ enrichment: { ...enrichment, attributions }, complete });
  }
}
