import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDbClient } from './client.js';
import { animeDatasetEntries, animeDatasetScores, jobRuns, works } from './schema/index.js';
import { startTestDatabase } from './testing/postgres.js';
import type { AppRole, TestDatabase } from './testing/postgres.js';

let database: TestDatabase;
let admin: postgres.Sql;
const clients: postgres.Sql[] = [];

const as = (role: AppRole): postgres.Sql => {
  const client = postgres(database.urlFor(role), { max: 1, onnotice: () => {} });
  clients.push(client);
  return client;
};

const anime = randomUUID();
const manga = randomUUID();

beforeAll(async () => {
  database = await startTestDatabase();
  admin = postgres(database.url, { max: 1, onnotice: () => {} });
  await admin`insert into app.works (id, media_type, origin) values
    (${anime}, 'anime', 'anime_dataset'), (${manga}, 'manga', 'mangadex')`;
  await admin`insert into app.anime_dataset_entries
    (work_id, default_title, episodes, sources, studios, fingerprint, release)
    values (${anime}, 'Shingeki no Kyojin', 25, array['https://myanimelist.net/anime/16498'],
      array['Wit Studio'], 'f0', '2026-47')`;
  await admin`insert into app.anime_dataset_scores (work_id, score) values (${anime}, 8.54)`;
});

afterAll(async () => {
  await Promise.all(clients.map((client) => client.end()));
  await admin?.end();
  await database?.stop();
});

describe('media types', () => {
  it('[CAT-09] reference media types carry their progression unit', async () => {
    const rows = await admin`select code, unit from app.media_types order by code`;
    expect(rows).toEqual([
      { code: 'anime', unit: 'episode' },
      { code: 'manga', unit: 'chapter' },
    ]);
  });

  it('[CAT-09] adding a media type requires no change to list tables', async () => {
    // A new type is one reference row: works, external ids and the unit follow without migration.
    await admin`insert into app.media_types (code, unit, label_fr, label_en)
      values ('manhwa', 'chapter', 'Manhwa', 'Manhwa')`;
    const api = as('app_api');
    const id = randomUUID();
    await api`insert into app.works (id, media_type, origin) values (${id}, 'manhwa', 'mangadex')`;
    await api`insert into app.external_ids (work_id, media_type, source, value, origin)
      values (${id}, 'manhwa', 'mangadex', ${randomUUID()}, 'mangadex')`;
    const [row] = await api`select w.media_type, t.unit from app.works w
      join app.media_types t on t.code = w.media_type where w.id = ${id}`;
    expect(row).toEqual({ media_type: 'manhwa', unit: 'chapter' });
    await expect(
      api`insert into app.works (id, media_type, origin) values (${randomUUID()}, 'novel', 'mangadex')`,
    ).rejects.toThrow(/foreign key/);
  });
});

describe('app_api privileges on the catalog', () => {
  it('[ADR-016] app_api reads the dataset and never writes it', async () => {
    const api = as('app_api');
    const [entry] = await api`select e.default_title, s.score from app.anime_dataset_entries e
      join app.anime_dataset_scores s using (work_id) where e.work_id = ${anime}`;
    expect(entry).toEqual({ default_title: 'Shingeki no Kyojin', score: '8.54' });
    await expect(
      api`update app.anime_dataset_entries set default_title = 'x' where work_id = ${anime}`,
    ).rejects.toThrow(/permission denied/);
    await expect(
      api`delete from app.anime_dataset_scores where work_id = ${anime}`,
    ).rejects.toThrow(/permission denied/);
    for (const table of [
      'anime_title_search',
      'tag_classifications',
      'tag_frequencies',
      'tag_corpus',
      'adult_overrides',
      'catalog_corrections',
    ]) {
      await api.unsafe(`select 1 from app.${table} limit 1`);
      await expect(api.unsafe(`delete from app.${table}`), table).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it('[D-29] app_api has no access to the import work tables', async () => {
    const api = as('app_api');
    for (const table of ['anime_dataset_load_entries', 'anime_dataset_load_dead'])
      await expect(api.unsafe(`select 1 from app.${table}`), table).rejects.toThrow(
        /permission denied/,
      );
  });

  it('[ADR-016] app_api writes works for manga only', async () => {
    const api = as('app_api');
    await expect(
      api`insert into app.works (id, media_type, origin) values (${randomUUID()}, 'anime', 'anime_dataset')`,
    ).rejects.toThrow(/row-level security/);
    const changedAnime = await api`update app.works set state = 'retired' where id = ${anime}`;
    expect(changedAnime.count).toBe(0);
    const changedManga = await api`update app.works set updated_at = now() where id = ${manga}`;
    expect(changedManga.count).toBe(1);
    await expect(
      api`update app.works set origin = 'anime_dataset' where id = ${manga}`,
    ).rejects.toThrow(/row-level security/);
    await expect(api`delete from app.works where id = ${manga}`).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('dataset import tables', () => {
  it('[D-29] work tables are unlogged and only app_import writes them', async () => {
    const tables = await admin`select relname as name, relpersistence as persistence
      from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r'
        and relname like 'anime_dataset%' order by relname`;
    expect(tables).toEqual([
      { name: 'anime_dataset_entries', persistence: 'p' },
      { name: 'anime_dataset_load_dead', persistence: 'u' },
      { name: 'anime_dataset_load_entries', persistence: 'u' },
      { name: 'anime_dataset_scores', persistence: 'p' },
    ]);
    const importer = as('app_import');
    await importer`insert into app.anime_dataset_load_dead (source, raw, source_id)
      values ('mal', '10002', 'mal:10002'), ('anidb', '10002', 'anidb:10002')`;
    await importer`insert into app.anime_dataset_load_entries
      (line_no, sources, source_ids, mal_ids, fingerprint, payload)
      values (1, array['https://myanimelist.net/anime/1'], array['mal:1'], array['1'], 'f',
        ${importer.json({ title: 'Cowboy Bebop' })})`;
    const [found] = await importer`select line_no from app.anime_dataset_load_entries
      where source_ids && array['mal:1']`;
    expect(found).toEqual({ line_no: 1 });
    await importer`truncate app.anime_dataset_load_entries, app.anime_dataset_load_dead`;
    for (const role of ['app_jobs'] as const) {
      const other = as(role);
      await expect(other`select 1 from app.anime_dataset_load_dead`).rejects.toThrow(
        /permission denied/,
      );
      await expect(other`select 1 from app.anime_dataset_entries`).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it('[D-29] app_import may analyze the work tables, and only them', async () => {
    const rows = await admin<{ table: string; maintain: boolean }[]>`
      select t as table, has_table_privilege('app_import', 'app.' || t, 'MAINTAIN') as maintain
      from unnest(array['anime_dataset_load_entries', 'anime_dataset_load_dead',
        'anime_dataset_entries']) t`;
    expect(rows).toEqual([
      { table: 'anime_dataset_load_entries', maintain: true },
      { table: 'anime_dataset_load_dead', maintain: true },
      { table: 'anime_dataset_entries', maintain: false },
    ]);
  });

  it('[D-29] the dataset entry has no last_seen_at column', async () => {
    const columns = await admin`select table_name from information_schema.columns
      where table_schema = 'app' and column_name = 'last_seen_at'`;
    expect(columns).toEqual([]);
  });

  it('[D-38] dataset lists round trip as text[] and the score cascades with its entry', async () => {
    const importer = createDbClient({ kind: 'import', url: database.urlFor('app_import') });
    try {
      const id = randomUUID();
      await importer.db.insert(works).values({ id, mediaType: 'anime', origin: 'anime_dataset' });
      await importer.db.insert(animeDatasetEntries).values({
        workId: id,
        defaultTitle: 'Mushishi',
        episodes: 0,
        sources: ['https://anidb.net/anime/2517'],
        synonyms: ['蟲師', 'Mushi-Shi'],
        studios: ['artland'],
        fingerprint: 'f1',
        release: '2026-48',
      });
      await importer.db.insert(animeDatasetScores).values({ workId: id, score: '8.71' });
      const [entry] = await importer.db
        .select()
        .from(animeDatasetEntries)
        .where(eq(animeDatasetEntries.workId, id));
      expect(entry).toMatchObject({ synonyms: ['蟲師', 'Mushi-Shi'], tags: [], episodes: 0 });
      await importer.db.delete(animeDatasetEntries).where(eq(animeDatasetEntries.workId, id));
      const scores = await importer.db
        .select()
        .from(animeDatasetScores)
        .where(eq(animeDatasetScores.workId, id));
      expect(scores).toEqual([]);
      await expect(importer.db.delete(works).where(eq(works.id, id))).rejects.toThrow();
    } finally {
      await importer.close();
    }
  });

  it('[D-38] studios are indexed after normalization, tags and search titles with GIN', async () => {
    const rows = await admin<{ indexdef: string }[]>`select indexdef from pg_indexes
      where schemaname = 'app' and indexdef like '%USING gin%' order by indexname`;
    const definitions = rows.map((row) => row.indexdef).join('\n');
    expect(definitions).toMatch(
      /anime_dataset_entries USING gin \(app\.normalize_array\(studios\)\)/,
    );
    expect(definitions).toMatch(/anime_dataset_entries USING gin \(tags\)/);
    expect(definitions).toMatch(/anime_title_search USING gin \(title_norm gin_trgm_ops\)/);
    expect(definitions).toMatch(/manga_snapshots USING gin \(tags\)/);
    const [match] = await admin`select count(*)::int as count from app.anime_dataset_entries
      where app.normalize_array(studios) @> array['wit studio']`;
    expect(match).toEqual({ count: 1 });
  });
});

describe('anime_tmdb_links', () => {
  const link = (workId: string, origin: string) => ({
    work_id: workId,
    tmdb_kind: 'tv',
    tmdb_id: 1429,
    tmdb_season_id: 3624,
    origin,
    verified: origin !== 'search',
    checked_at: new Date(),
  });
  const newAnime = async (): Promise<string> => {
    const id = randomUUID();
    await admin`insert into app.works (id, media_type, origin) values (${id}, 'anime', 'anime_dataset')`;
    return id;
  };

  it('[D-41] the API writes search rows and only converts the season of other rows', async () => {
    const searched = await newAnime();
    const fromWikidata = await newAnime();
    await admin`insert into app.anime_tmdb_links ${admin(link(fromWikidata, 'wikidata'))}`;
    const api = as('app_api');
    await api`insert into app.anime_tmdb_links ${api(link(searched, 'search'))}`;
    await api`update app.anime_tmdb_links set tmdb_id = 1430, tmdb_fetched_at = now()
      where work_id = ${searched}`;
    await expect(
      api`insert into app.anime_tmdb_links ${api(link(await newAnime(), 'wikidata'))}`,
    ).rejects.toThrow(/row-level security/);
    await expect(
      api`update app.anime_tmdb_links set origin = 'manual' where work_id = ${searched}`,
    ).rejects.toThrow(/may only convert/);
    const converted = await api`update app.anime_tmdb_links
      set tmdb_season = 3, tmdb_fetched_at = now() where work_id = ${fromWikidata}`;
    expect(converted.count).toBe(1);
    await expect(
      api`update app.anime_tmdb_links set tmdb_id = 1 where work_id = ${fromWikidata}`,
    ).rejects.toThrow(/may only convert/);
    const rows = await admin`select tmdb_id, tmdb_season from app.anime_tmdb_links
      where work_id in (${searched}, ${fromWikidata}) order by tmdb_id`;
    expect(rows).toEqual([
      { tmdb_id: 1429, tmdb_season: 3 },
      { tmdb_id: 1430, tmdb_season: null },
    ]);
  });

  it('[DISPO-01] the API deletes a search row whose TMDB record is gone, never another row', async () => {
    const searched = await newAnime();
    const fromWikidata = await newAnime();
    const manual = await newAnime();
    await admin`insert into app.anime_tmdb_links ${admin(link(searched, 'search'))}`;
    await admin`insert into app.anime_tmdb_links ${admin(link(fromWikidata, 'wikidata'))}`;
    await admin`insert into app.anime_tmdb_links ${admin(link(manual, 'manual'))}`;
    const api = as('app_api');
    const deleted = await api`delete from app.anime_tmdb_links
      where work_id in (${searched}, ${fromWikidata}, ${manual})`;
    expect(deleted.count).toBe(1);
    const rows = await admin`select origin from app.anime_tmdb_links
      where work_id in (${searched}, ${fromWikidata}, ${manual}) order by origin`;
    expect(rows).toEqual([{ origin: 'manual' }, { origin: 'wikidata' }]);
  });

  it('[D-41] the import writes wikidata and mapping rows and never replaces a manual one', async () => {
    const searched = await newAnime();
    const manual = await newAnime();
    await admin`insert into app.anime_tmdb_links ${admin(link(searched, 'search'))}`;
    await admin`insert into app.anime_tmdb_links ${admin(link(manual, 'manual'))}`;
    const importer = as('app_import');
    await importer`insert into app.anime_tmdb_links ${importer(link(await newAnime(), 'mapping'))}`;
    const replaced = await importer`update app.anime_tmdb_links
      set origin = 'wikidata', verified = true where work_id = ${searched}`;
    expect(replaced.count).toBe(1);
    const untouched = await importer`update app.anime_tmdb_links
      set origin = 'wikidata' where work_id = ${manual}`;
    expect(untouched.count).toBe(0);
    await expect(
      importer`insert into app.anime_tmdb_links ${importer(link(await newAnime(), 'search'))}`,
    ).rejects.toThrow(/row-level security/);
    const deleted = await importer`delete from app.anime_tmdb_links where work_id = ${manual}`;
    expect(deleted.count).toBe(0);
  });

  it('[D-41] several works may share one TMDB entry, a movie has no season', async () => {
    const first = await newAnime();
    const second = await newAnime();
    await admin`insert into app.anime_tmdb_links ${admin(link(first, 'manual'))}`;
    await admin`insert into app.anime_tmdb_links ${admin(link(second, 'manual'))}`;
    await expect(
      admin`insert into app.anime_tmdb_links ${admin({ ...link(await newAnime(), 'manual'), tmdb_kind: 'movie' })}`,
    ).rejects.toThrow(/anime_tmdb_links_movie_check/);
  });

  it('[D-41] the cleanup job purges TMDB information on every row', async () => {
    const searched = await newAnime();
    const fromWikidata = await newAnime();
    const old = new Date('2026-01-01T00:00:00Z');
    await admin`insert into app.anime_tmdb_links ${admin({ ...link(searched, 'search'), tmdb_fetched_at: old })}`;
    await admin`insert into app.anime_tmdb_links ${admin({ ...link(fromWikidata, 'wikidata'), tmdb_season: 2, tmdb_fetched_at: old })}`;
    const jobs = as('app_jobs');
    await jobs`delete from app.anime_tmdb_links where work_id = ${searched}`;
    await jobs`update app.anime_tmdb_links set tmdb_season = null, tmdb_fetched_at = null
      where work_id = ${fromWikidata}`;
    const rows = await admin`select work_id, tmdb_season, tmdb_fetched_at from app.anime_tmdb_links
      where work_id in (${searched}, ${fromWikidata})`;
    expect(rows).toEqual([{ work_id: fromWikidata, tmdb_season: null, tmdb_fetched_at: null }]);
  });
});

describe('job_runs', () => {
  it('[ADR-024] import and cleanup jobs record their runs, the API has no access', async () => {
    const importer = createDbClient({ kind: 'import', url: database.urlFor('app_import') });
    try {
      const [run] = await importer.db.insert(jobRuns).values({ job: 'dataset_import' }).returning();
      expect(run).toMatchObject({ status: 'running', counters: {}, finishedAt: null });
      await importer.db
        .update(jobRuns)
        .set({ status: 'succeeded', finishedAt: new Date(), counters: { release: '2026-48' } })
        .where(eq(jobRuns.id, run?.id ?? 0));
      await expect(importer.db.delete(jobRuns)).rejects.toThrow();
    } finally {
      await importer.close();
    }
    const jobs = as('app_jobs');
    await jobs`insert into app.job_runs (job) values ('cleanup')`;
    await jobs`delete from app.job_runs where job = 'cleanup'`;
    await expect(as('app_api')`select 1 from app.job_runs`).rejects.toThrow(/permission denied/);
  });
});
