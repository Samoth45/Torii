// What Postgres knows for the enrichment of an anime (specs 2.4, 4.3, T-307): the work's state and
// MyAnimeList id, and the catalog works the typed relations point to. Direct SQL, no port (catalog
// module, ADR-027): the object only lets the read model be tested without a database.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import type { ContentRating, WorkState } from '@torii/shared';

export interface EnrichedAnime {
  readonly state: WorkState;
  /** Smallest MyAnimeList id of the work (a work may have two, 6.5); null without any. */
  readonly malId: number | null;
}

export interface RelationRef {
  readonly mediaType: 'anime' | 'manga';
  readonly malId: number;
}

/** The catalog work a MyAnimeList id leads to, after a merge. */
export interface RelationTarget {
  readonly workId: string;
  readonly state: WorkState;
  readonly contentRating: ContentRating;
  /** Manga: MangaDex id of the work, the key of its page; null when unknown. */
  readonly mangadexId: string | null;
}

export interface AnimeEnrichmentWorks {
  /** Null when no anime has this id. */
  animeOf(workId: string): Promise<EnrichedAnime | null>;
  /** Keyed by `refKey`; a reference matching no work of the catalog is absent. */
  targetsOf(refs: readonly RelationRef[]): Promise<ReadonlyMap<string, RelationTarget>>;
}

export const refKey = (ref: RelationRef): string => `${ref.mediaType}:${ref.malId}`;

/** MyAnimeList ids are positive integers (`external_ids.value` is text). */
const MAL_ID = '^[1-9][0-9]{0,8}$';

type AnimeRow = { readonly state: WorkState; readonly mal_id: number | null };

type TargetRow = {
  readonly media_type: 'anime' | 'manga';
  readonly value: string;
  readonly id: string;
  readonly state: WorkState;
  readonly content_rating: ContentRating;
  readonly mangadex_id: string | null;
};

export const sqlAnimeEnrichmentWorks = (db: Db): AnimeEnrichmentWorks => ({
  async animeOf(workId) {
    const [row] = await db.execute<AnimeRow>(sql`
      select w.state,
        (select min(x.value::int) from app.external_ids x
          where x.work_id = w.id and x.media_type = 'anime' and x.source = 'mal'
            and x.value ~ ${MAL_ID}) as mal_id
      from app.works w
      where w.id = ${workId} and w.media_type = 'anime'`);
    return row === undefined ? null : { state: row.state, malId: row.mal_id };
  },

  async targetsOf(refs) {
    if (refs.length === 0) return new Map();
    const values = sql.join(
      refs.map((ref) => sql`(${ref.mediaType}, ${String(ref.malId)})`),
      sql`, `,
    );
    const rows = await db.execute<TargetRow>(sql`
      select v.media_type, v.value, w.id, w.state, w.content_rating,
        (select m.value from app.external_ids m
          where m.work_id = w.id and m.media_type = 'manga' and m.source = 'mangadex'
          order by m.value limit 1) as mangadex_id
      from (values ${values}) v(media_type, value)
      join app.external_ids x
        on x.media_type = v.media_type and x.source = 'mal' and x.value = v.value
      join app.works linked on linked.id = x.work_id
      join app.works w on w.id = coalesce(linked.merged_into, linked.id)`);
    return new Map(
      rows.map((row) => [
        refKey({ mediaType: row.media_type, malId: Number(row.value) }),
        {
          workId: row.id,
          state: row.state,
          contentRating: row.content_rating,
          mangadexId: row.mangadex_id,
        },
      ]),
    );
  },
});
