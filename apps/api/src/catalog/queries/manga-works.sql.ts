// What Postgres knows of the manga read from MangaDex (specs 2.4, SRC-03, T-306): our decisions on
// their `works` row (state) and the minimal snapshot of the manga in lists. Direct SQL, no port
// (catalog module, ADR-027): the object only lets the read models be tested without a database.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import type { WorkState } from '@torii/shared';

export interface MangaWorkRow {
  readonly state: WorkState;
  readonly updatedAt: number;
}

/** A `manga_snapshots` row as the details page refreshes it (2.4, ADR-015). */
export interface MangaSnapshot {
  readonly mangadexId: string;
  readonly defaultTitle: string;
  /** French and English titles only. */
  readonly titles: Readonly<Record<string, string>>;
  /** MangaDex `fileName`, never a URL (D-45). */
  readonly coverFile: string | null;
  /** MangaDex tag ids. */
  readonly tags: readonly string[];
  readonly chapterCount: number | null;
  readonly status: string | null;
  readonly demographic: string | null;
  readonly year: number | null;
  /** `statistics.rating.bayesian`, 2 decimals (V-07). */
  readonly mangadexRating: number | null;
}

export interface MangaWorks {
  /** `works` rows of these work ids; a manga never put in a list has none. */
  rowsOf(workIds: readonly string[]): Promise<ReadonlyMap<string, MangaWorkRow>>;
  /**
   * Refreshes the snapshot of a manga already referenced. Never creates one: a snapshot is created
   * when a list first references the manga (push, T-506). True when a row was refreshed.
   */
  refreshSnapshot(snapshot: MangaSnapshot): Promise<boolean>;
}

type WorkRow = { id: string; state: WorkState; updated_at: number };

export const sqlMangaWorks = (db: Db): MangaWorks => ({
  async rowsOf(workIds) {
    if (workIds.length === 0) return new Map();
    const rows = await db.execute<WorkRow>(sql`
      select id, state, floor(extract(epoch from updated_at) * 1000)::float8 as updated_at
      from app.works
      where media_type = 'manga' and id in (${sql.join(
        workIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`);
    return new Map(
      rows.map((row) => [row.id, { state: row.state, updatedAt: Number(row.updated_at) }]),
    );
  },

  async refreshSnapshot(snapshot) {
    const tags = sql`array[${sql.join(
      snapshot.tags.map((tag) => sql`${tag}`),
      sql`, `,
    )}]::text[]`;
    const rows = await db.execute<{ work_id: string }>(sql`
      update app.manga_snapshots set
        default_title = ${snapshot.defaultTitle},
        titles = ${JSON.stringify(snapshot.titles)}::jsonb,
        cover_file = ${snapshot.coverFile},
        tags = ${tags},
        chapter_count = ${snapshot.chapterCount},
        status = ${snapshot.status},
        demographic = ${snapshot.demographic},
        year = ${snapshot.year},
        mangadex_rating = ${snapshot.mangadexRating},
        refreshed_at = now()
      where mangadex_id = ${snapshot.mangadexId}::uuid
      returning work_id`);
    return rows.length > 0;
  },
});
