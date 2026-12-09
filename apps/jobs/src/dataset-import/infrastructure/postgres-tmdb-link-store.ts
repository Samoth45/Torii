// Adapter of the TmdbLinkStore port (D-41, specs 2.4, 6.5 step 6), role `app_import`. One
// transaction, apart from the dataset one. Priority manual > wikidata > mapping > search: a row
// is replaced only by a higher origin, or by the same origin when its value changes.
import { schema } from '@torii/db';
import type { Db } from '@torii/db';
import { eq, sql } from 'drizzle-orm';

import type {
  MappedWork,
  TmdbLink,
  TmdbLinkCounts,
  TmdbLinkPlan,
  TmdbLinkStore,
  TmdbRunOutcome,
} from '../application/ports.js';
import { importTransaction } from './import-transaction.js';

const { jobRuns } = schema;

export const TMDB_MAPPING_JOB = 'tmdb_mapping';

const candidateRows = (origin: TmdbLink['origin'], links: readonly TmdbLink[] | null) =>
  (links ?? []).map((link) => ({
    work_id: link.workId,
    origin,
    tmdb_kind: link.target.kind,
    tmdb_id: link.target.tmdbId,
    tmdb_season: link.target.season,
    tmdb_season_id: link.target.seasonId,
    episode_offset: link.target.offset,
    mapping_ref: link.ref,
  }));

const count = (rows: readonly { count: number }[]): number => rows[0]?.count ?? 0;

export class PostgresTmdbLinkStore implements TmdbLinkStore {
  constructor(private readonly db: Db) {}

  async startRun(): Promise<number> {
    const [run] = await this.db
      .insert(jobRuns)
      .values({ job: TMDB_MAPPING_JOB })
      .returning({ id: jobRuns.id });
    if (run === undefined) throw new Error('No job run');
    return run.id;
  }

  async finishRun(runId: number, outcome: TmdbRunOutcome): Promise<void> {
    await this.db
      .update(jobRuns)
      .set({
        status: outcome.status,
        counters: outcome.counters,
        error: outcome.error ?? null,
        finishedAt: sql`now()`,
      })
      .where(eq(jobRuns.id, runId));
  }

  async datasetWorks(): Promise<ReadonlyMap<string, MappedWork>> {
    const rows = await this.db.execute<{
      id: string;
      work_id: string;
      type: string | null;
      episodes: number | null;
    }>(sql`
      select e.source || ':' || e.value as id, e.work_id::text, d.type, d.episodes
      from app.external_ids e join app.anime_dataset_entries d on d.work_id = e.work_id
      where e.origin = 'dataset' and e.media_type = 'anime'
        and e.source in ('mal', 'anilist', 'anidb')`);
    return new Map(
      rows.map((row) => [
        row.id,
        { workId: row.work_id, type: row.type, episodes: row.episodes } satisfies MappedWork,
      ]),
    );
  }

  writeLinks(plan: TmdbLinkPlan): Promise<TmdbLinkCounts> {
    const candidates = [
      ...candidateRows('wikidata', plan.wikidata),
      ...candidateRows('mapping', plan.animeListsEnabled ? plan.mapping : null),
    ];
    return importTransaction(this.db, async (tx) => {
      await tx.execute(sql`
        create temp table tmdb_candidates on commit drop as
        select * from jsonb_to_recordset(${JSON.stringify(candidates)}::jsonb) as c(
          work_id uuid, origin text, tmdb_kind text, tmdb_id int, tmdb_season int,
          tmdb_season_id int, episode_offset int, mapping_ref text)`);

      let deleted = 0;
      const deleteRows = async (condition: ReturnType<typeof sql>) => {
        const rows = await tx.execute<{ count: number }>(sql`
          with gone as (delete from app.anime_tmdb_links l where ${condition} returning 1)
          select count(*)::int as count from gone`);
        deleted += count(rows);
      };
      // `disabled` removes every Anime-Lists row (D-41). A source read in full removes its rows
      // that it no longer gives; a source not read in full keeps them (6.5 step 6).
      if (!plan.animeListsEnabled) await deleteRows(sql`l.origin = 'mapping'`);
      for (const [origin, read] of [
        ['wikidata', plan.wikidata !== null],
        ['mapping', plan.animeListsEnabled && plan.mapping !== null],
      ] as const)
        if (read)
          await deleteRows(sql`l.origin = ${origin} and not exists (
            select 1 from tmdb_candidates c where c.work_id = l.work_id and c.origin = ${origin})`);

      // One target per work, Wikidata first.
      await tx.execute(sql`
        create temp table tmdb_targets on commit drop as
        select distinct on (c.work_id) c.*, null::timestamptz as tmdb_fetched_at
        from tmdb_candidates c
        order by c.work_id, c.origin = 'wikidata' desc`);
      // A Wikidata season keeps the season number the API converted, while it is the same season.
      await tx.execute(sql`
        update tmdb_targets t
        set tmdb_season = l.tmdb_season, tmdb_fetched_at = l.tmdb_fetched_at
        from app.anime_tmdb_links l
        where t.origin = 'wikidata' and l.work_id = t.work_id and l.tmdb_kind = t.tmdb_kind
          and l.tmdb_id = t.tmdb_id and l.tmdb_season_id = t.tmdb_season_id`);
      // Wikidata has no episode offset: Anime-Lists gives it when it names the same series and
      // season (2.4). Anime-Lists not read in full: the offset already written stays.
      if (plan.animeListsEnabled && plan.mapping !== null)
        await tx.execute(sql`
          update tmdb_targets t set episode_offset = m.episode_offset
          from tmdb_candidates m
          where t.origin = 'wikidata' and m.origin = 'mapping' and m.work_id = t.work_id
            and t.tmdb_kind = 'tv' and m.tmdb_kind = 'tv' and m.tmdb_id = t.tmdb_id
            and m.tmdb_season = t.tmdb_season`);
      else if (plan.animeListsEnabled)
        await tx.execute(sql`
          update tmdb_targets t set episode_offset = l.episode_offset
          from app.anime_tmdb_links l
          where t.origin = 'wikidata' and l.origin = 'wikidata' and l.work_id = t.work_id
            and l.tmdb_id = t.tmdb_id and l.tmdb_season_id is not distinct from t.tmdb_season_id`);

      const added = await tx.execute<{ count: number }>(sql`
        with added as (
          insert into app.anime_tmdb_links (work_id, tmdb_kind, tmdb_id, tmdb_season,
            tmdb_season_id, episode_offset, origin, verified, mapping_ref, checked_at,
            tmdb_fetched_at)
          select t.work_id, t.tmdb_kind, t.tmdb_id, t.tmdb_season, t.tmdb_season_id,
            t.episode_offset, t.origin, true, t.mapping_ref, now(), t.tmdb_fetched_at
          from tmdb_targets t
          where not exists (select 1 from app.anime_tmdb_links l where l.work_id = t.work_id)
          returning 1)
        select count(*)::int as count from added`);
      // `mapping_ref` and `checked_at` are those of the last written value: a new version of the
      // file alone rewrites nothing.
      const updated = await tx.execute<{ count: number }>(sql`
        with updated as (
          update app.anime_tmdb_links l
          set tmdb_kind = t.tmdb_kind, tmdb_id = t.tmdb_id, tmdb_season = t.tmdb_season,
            tmdb_season_id = t.tmdb_season_id, episode_offset = t.episode_offset,
            origin = t.origin, verified = true, mapping_ref = t.mapping_ref, checked_at = now(),
            tmdb_fetched_at = t.tmdb_fetched_at
          from tmdb_targets t
          where l.work_id = t.work_id and l.origin <> 'manual'
            and (case l.origin when 'wikidata' then 1 when 'mapping' then 2 else 3 end)
              >= (case t.origin when 'wikidata' then 1 else 2 end)
            and (l.origin, l.tmdb_kind, l.tmdb_id, l.tmdb_season, l.tmdb_season_id,
                 l.episode_offset, l.verified)
              is distinct from (t.origin, t.tmdb_kind, t.tmdb_id, t.tmdb_season,
                 t.tmdb_season_id, t.episode_offset, true)
          returning 1)
        select count(*)::int as count from updated`);

      const origins = await tx.execute<{ origin: string; count: number }>(sql`
        select origin, count(*)::int as count from app.anime_tmdb_links group by origin`);
      return {
        added: count(added),
        updated: count(updated),
        deleted,
        rowsByOrigin: Object.fromEntries(origins.map((row) => [row.origin, row.count])),
      };
    });
  }
}
