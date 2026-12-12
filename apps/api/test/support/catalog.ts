// Seeds catalog rows for the catalog tests, as the dataset import writes them (specs 2.4, 6.5):
// work, dataset entry, score, `dataset` external ids and the title search rows (default title
// first, then the synonyms). Written through the owner role, like the import's own tables.
import { randomUUID } from 'node:crypto';

import type { Sql } from 'postgres';

export interface SeedAnime {
  readonly id?: string;
  readonly title: string;
  readonly synonyms?: readonly string[];
  readonly type?: string | null;
  readonly status?: string | null;
  readonly year?: number | null;
  readonly season?: string | null;
  readonly episodes?: number | null;
  readonly tags?: readonly string[];
  readonly studios?: readonly string[];
  readonly producers?: readonly string[];
  readonly score?: number | null;
  readonly pictureUrl?: string | null;
  /** `source:value`, e.g. `mal:1`. */
  readonly sourceIds?: readonly string[];
  readonly relatedUrls?: readonly string[];
  readonly state?: 'active' | 'retired' | 'merged' | 'excluded';
  readonly mergedInto?: string;
  readonly contentRating?: 'safe' | 'suggestive' | 'erotica';
}

export const seedAnime = async (sql: Sql, anime: SeedAnime): Promise<string> => {
  const id = anime.id ?? randomUUID();
  await sql.begin(async (tx) => {
    await tx`
      insert into app.works (id, media_type, origin, state, merged_into, content_rating)
      values (${id}, 'anime', 'anime_dataset', ${anime.state ?? 'active'},
        ${anime.mergedInto ?? null}, ${anime.contentRating ?? 'safe'})`;
    await tx`
      insert into app.anime_dataset_entries (work_id, default_title, type, episodes, status,
        season, year, picture_url, sources, synonyms, tags, studios, producers, related_urls,
        fingerprint, release)
      values (${id}, ${anime.title}, ${anime.type === undefined ? 'TV' : anime.type},
        ${anime.episodes === undefined ? 12 : anime.episodes},
        ${anime.status === undefined ? 'FINISHED' : anime.status},
        ${anime.season === undefined ? 'SPRING' : anime.season},
        ${anime.year === undefined ? 2010 : anime.year},
        ${anime.pictureUrl === undefined ? 'https://cdn.myanimelist.net/images/anime/1.jpg' : anime.pictureUrl},
        ${[]}, ${[...(anime.synonyms ?? [])]}, ${[...(anime.tags ?? [])]},
        ${[...(anime.studios ?? [])]}, ${[...(anime.producers ?? [])]},
        ${[...(anime.relatedUrls ?? [])]}, 'fingerprint', '2026-49')`;
    if (anime.score !== null)
      await tx`insert into app.anime_dataset_scores (work_id, score) values (${id}, ${anime.score ?? 7})`;
    for (const sourceId of anime.sourceIds ?? []) {
      const [source, value] = sourceId.split(':');
      await tx`
        insert into app.external_ids (work_id, media_type, source, value, origin)
        values (${id}, 'anime', ${source!}, ${value!}, 'dataset')`;
    }
    // The import drops the title rows of retired and merged works (2.4).
    if (anime.state === 'retired' || anime.state === 'merged') return;
    await tx`
      insert into app.anime_title_search (work_id, title, title_norm, is_default)
      values (${id}, ${anime.title}, app.normalize(${anime.title}), true)`;
    for (const synonym of anime.synonyms ?? [])
      await tx`
        insert into app.anime_title_search (work_id, title, title_norm, is_default)
        values (${id}, ${synonym}, app.normalize(${synonym}), false)
        on conflict (work_id, title_norm) do nothing`;
  });
  return id;
};

export const clearCatalog = async (sql: Sql): Promise<void> => {
  await sql`truncate app.anime_title_search, app.anime_dataset_scores, app.external_ids,
    app.anime_dataset_entries, app.works cascade`;
};
