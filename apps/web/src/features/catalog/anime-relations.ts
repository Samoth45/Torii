// Related works of the anime page (CAT-04). The typed relations of the enrichment come first, in
// its order, each with the dataset summary of the work when there is one (cover, titles). Then the
// dataset relations the enrichment does not list, untyped. A work of the catalog links to its page:
// an anime by its id, a manga by its MangaDex id. A work outside the catalog has no link (CA2).
import type { AnimeRelation, RelationType, TypedRelation, WorkSummary } from '@torii/shared';

export type AnimeRelationItem = {
  readonly key: string;
  readonly type: RelationType | null;
  readonly mediaType: 'anime' | 'manga';
  /** Name at the source: the title shown when the work has no summary. */
  readonly name: string;
  readonly work?: WorkSummary;
  readonly href?: string;
};

const animeHref = (id: string): string => `/anime/${id}`;
const mangaHref = (mangadexId: string): string => `/manga/${mangadexId}`;

export const animeRelations = (
  relations: readonly AnimeRelation[],
  typed: readonly TypedRelation[] | null,
): AnimeRelationItem[] => {
  const summaries = new Map(relations.map(({ work }) => [work.id, work]));
  const items: AnimeRelationItem[] = (typed ?? []).map((relation, index) => {
    const work =
      relation.mediaType === 'anime' && relation.workId !== null
        ? summaries.get(relation.workId)
        : undefined;
    const href =
      relation.mediaType === 'anime'
        ? relation.workId === null
          ? undefined
          : animeHref(relation.workId)
        : relation.mangadexId === undefined
          ? undefined
          : mangaHref(relation.mangadexId);
    return {
      key:
        relation.workId === null
          ? `${relation.type}:${String(index)}`
          : `${relation.mediaType}:${relation.workId}`,
      type: relation.type,
      mediaType: relation.mediaType,
      name: relation.name,
      ...(work === undefined ? {} : { work }),
      ...(href === undefined ? {} : { href }),
    };
  });
  const listed = new Set(items.map((item) => item.work?.id ?? item.key));
  for (const { work } of relations) {
    if (listed.has(work.id)) continue;
    items.push({
      key: `anime:${work.id}`,
      type: null,
      mediaType: 'anime',
      name: work.defaultTitle,
      work,
      href: animeHref(work.id),
    });
  }
  return items;
};
