// GET /anime/:id/enrichment (specs 4.3, ADR-014, T-307, T-308): what the Jikan v4 source and TMDB
// add to an anime of the catalog, read on demand and cached (ADR-015). Never blocking: a block the
// source cannot give is null, and the page renders without it (CAT-07 CA1, SRC-04, LANG-02 CA3).
import { err, ok } from '@torii/shared';
import type {
  AnimeEnrichment,
  AnimeEnrichmentQuery as AnimeEnrichmentOptions,
  Attribution,
  InterfaceLocale,
  Result,
  TypedRelation,
} from '@torii/shared';

import type {
  AnimeEnrichmentSource,
  AnimeTmdbLookup,
  SourceRelation,
  TmdbSynopsis,
} from '../../sources/index.js';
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
  availabilityStatus: 'unknown',
  attributions: [],
};

/** LANG-03: the synopsis in the interface language, otherwise in the other one, with its language. */
export const synopsisFor = (
  locale: InterfaceLocale,
  synopses: { readonly [language in InterfaceLocale]?: string | undefined },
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

/** The part of the TMDB lookup the read model needs (D-41, T-308). */
export type TmdbLookup = Pick<AnimeTmdbLookup, 'resolve'>;

/**
 * LANG-03: TMDB's synopsis of a later season, in the interface language, then in the other one,
 * then Jikan's English one, never the series' (CA1). Otherwise the interface language, then the
 * other one: French from TMDB, English from Jikan (an entry per MAL work, ADR-014).
 */
export const combinedSynopsis = (
  locale: InterfaceLocale,
  tmdb: TmdbSynopsis | null,
  jikanEnglish: string | null,
): { synopsis: AnimeEnrichment['synopsis']; fromTmdb: boolean } => {
  const english = jikanEnglish ?? undefined;
  if (tmdb?.scope === 'season') {
    const season = synopsisFor(locale, { fr: tmdb.fr, en: tmdb.en });
    if (season !== null) return { synopsis: season, fromTmdb: true };
    return { synopsis: synopsisFor(locale, { en: english }), fromTmdb: false };
  }
  const synopsis = synopsisFor(locale, { fr: tmdb?.fr, en: english });
  return {
    synopsis,
    fromTmdb: synopsis !== null && synopsis.language === 'fr' && tmdb?.fr !== undefined,
  };
};

export class AnimeEnrichmentQuery {
  constructor(
    private readonly source: AnimeEnrichmentSource,
    private readonly tmdb: TmdbLookup,
    private readonly works: AnimeEnrichmentWorks,
  ) {}

  async execute(
    id: string,
    options: AnimeEnrichmentOptions,
  ): Promise<Result<AnimeEnrichmentView, 'WORK_NOT_FOUND'>> {
    const anime = await this.works.animeOf(id);
    if (anime === null || anime.state === 'excluded') return err('WORK_NOT_FOUND');
    const jikan = anime.malId !== null && this.source.enabled;
    const [parts, tmdb] = await Promise.all([
      jikan && anime.malId !== null ? this.source.enrichment(anime.malId) : Promise.resolve(null),
      this.tmdb.resolve(id, anime.matched, options.country),
    ]);

    const record = parts === null || 'error' in parts.anime ? null : parts.anime.value;
    const characters =
      parts === null || 'error' in parts.characters ? null : parts.characters.value;
    const staff = parts === null || 'error' in parts.staff ? null : parts.staff.value;
    const jikanComplete =
      parts === null ||
      !('error' in parts.anime || 'error' in parts.characters || 'error' in parts.staff);

    const targets =
      record === null || record.relations.length === 0
        ? new Map<string, RelationTarget>()
        : await this.works.targetsOf(record.relations);
    const synopsis = combinedSynopsis(options.locale, tmdb.synopsis, record?.synopsis ?? null);
    const enrichment: AnimeEnrichment = {
      ...EMPTY,
      titles: record === null ? null : { ...record.titles },
      synopsis: synopsis.synopsis,
      bannerUrl: tmdb.bannerUrl,
      typedRelations:
        record === null ? null : typedRelations(id, record.relations, targets, options.erotica),
      characters: characters === null ? null : [...characters],
      staff: staff === null ? null : [...staff],
      availability: tmdb.availability,
      availabilityStatus: tmdb.availabilityStatus,
    };
    const fromJikan = (
      ['titles', 'synopsis', 'typedRelations', 'characters', 'staff'] as const
    ).filter((block) => enrichment[block] !== null && !(block === 'synopsis' && synopsis.fromTmdb));
    const fromTmdb = [
      ...(synopsis.fromTmdb ? (['synopsis'] as const) : []),
      ...(enrichment.bannerUrl === null ? [] : (['bannerUrl'] as const)),
    ];
    const attributions: Attribution[] = [
      ...(fromJikan.length === 0
        ? []
        : [{ source: 'myanimelist' as const, via: 'tenrai' as const, blocks: fromJikan }]),
      ...(fromTmdb.length === 0 ? [] : [{ source: 'tmdb' as const, blocks: fromTmdb }]),
      ...(enrichment.availability === null
        ? []
        : [
            {
              source: 'justwatch' as const,
              via: 'tmdb' as const,
              blocks: ['availability' as const],
            },
          ]),
    ];
    return ok({
      enrichment: { ...enrichment, attributions },
      complete: jikanComplete && tmdb.complete,
    });
  }
}
