// Anime → TMDB links from Wikidata and Anime-Lists (specs 6.5 step 6, D-41, V-03 § 13.2, § 15.3).
// Pure: the sources give statements and entries, the store gives the dataset works.
import type {
  AnimeListsFile,
  MappedWork,
  TmdbLink,
  TmdbTarget,
  WikidataKey,
  WikidataStatement,
} from './ports.js';

/** Works named in the counters when a conflict leaves them without a link, at most. */
export const CONFLICT_SAMPLE_LIMIT = 20;

/** Keys in the order used to name a work in the counters. */
const KEY_ORDER: readonly WikidataKey[] = ['mal', 'anilist', 'anidb'];

export interface ConflictCounts {
  /** Several values, one only of the kind of the work: kept. */
  readonly resolvedByType: number;
  /** Several values, none or several of the kind of the work: no link. */
  readonly ignored: number;
  /** `source:value` of some ignored works, to check by hand. */
  readonly ignoredSample: readonly string[];
}

export interface BuiltLinks {
  readonly links: readonly TmdbLink[];
  readonly conflicts: ConflictCounts;
}

export interface BuiltMappingLinks extends BuiltLinks {
  /** Entries with several movies: the first one is kept (V-03 § 15.3). */
  readonly multipleMovies: number;
  /** Movies and one-episode specials pointing to `tv:… S0`: not written, T-308 searches (§ 6.2). */
  readonly seasonZeroMoviesSkipped: number;
}

const targetKey = (target: TmdbTarget): string =>
  [target.kind, target.tmdbId, target.season, target.seasonId, target.offset].join(':');

/** The TMDB kind a dataset type stands for; null when the type says nothing. */
const kindOfType = (type: string | null): TmdbTarget['kind'] | null => {
  if (type === 'MOVIE') return 'movie';
  if (type === 'TV' || type === 'ONA' || type === 'OVA' || type === 'SPECIAL') return 'tv';
  return null;
};

interface Candidate {
  readonly target: TmdbTarget;
  readonly ref: string;
}

/**
 * One link per work: its only value, or, when the sources disagree, the only value of the kind of
 * the work (MOVIE → `movie`, TV/ONA/OVA/SPECIAL → `tv`). Otherwise no link (decided for T-302).
 */
const resolve = (
  origin: TmdbLink['origin'],
  byWork: ReadonlyMap<
    string,
    { work: MappedWork; name: string; candidates: Map<string, Candidate> }
  >,
): BuiltLinks => {
  const links: TmdbLink[] = [];
  let resolvedByType = 0;
  let ignored = 0;
  const ignoredNames: string[] = [];
  for (const { work, name, candidates } of byWork.values()) {
    let values = [...candidates.values()];
    if (values.length > 1) {
      const kind = kindOfType(work.type);
      values = values.filter((candidate) => candidate.target.kind === kind);
      if (values.length === 1) resolvedByType += 1;
      else {
        ignored += 1;
        ignoredNames.push(name);
        continue;
      }
    }
    const [chosen] = values;
    if (chosen !== undefined)
      links.push({ workId: work.workId, origin, target: chosen.target, ref: chosen.ref });
  }
  return {
    links,
    conflicts: {
      resolvedByType,
      ignored,
      // Names carry their key rank first (`0mal:1`), so the sample sorts MAL ids first.
      ignoredSample: ignoredNames
        .sort()
        .slice(0, CONFLICT_SAMPLE_LIMIT)
        .map((name) => name.slice(1)),
    },
  };
};

const itemNumber = (item: string): number => Number(item.slice(1));

/** Adds a candidate to its work; the same value from several items keeps the lowest `Q…`. */
const collect = (
  byWork: Map<string, { work: MappedWork; name: string; candidates: Map<string, Candidate> }>,
  work: MappedWork,
  name: string,
  candidate: Candidate,
): void => {
  let entry = byWork.get(work.workId);
  if (entry === undefined) {
    entry = { work, name, candidates: new Map() };
    byWork.set(work.workId, entry);
  }
  if (name < entry.name) entry.name = name;
  const key = targetKey(candidate.target);
  const known = entry.candidates.get(key);
  if (known === undefined || candidate.ref < known.ref) entry.candidates.set(key, candidate);
};

/** Wikidata statements, all 3 keys, to one `wikidata` link per work (6.5 step 6). */
export const buildWikidataLinks = (
  statements: readonly WikidataStatement[],
  works: ReadonlyMap<string, MappedWork>,
): BuiltLinks => {
  interface Item {
    readonly keys: Set<string>;
    readonly tvs: Set<number>;
    readonly movies: Set<number>;
    readonly seasons: Map<number, Set<number>>;
  }
  const items = new Map<string, Item>();
  for (const statement of statements) {
    let item = items.get(statement.item);
    if (item === undefined) {
      item = { keys: new Set(), tvs: new Set(), movies: new Set(), seasons: new Map() };
      items.set(statement.item, item);
    }
    item.keys.add(`${statement.key}:${statement.value}`);
    if (statement.tv !== undefined) item.tvs.add(statement.tv);
    if (statement.movie !== undefined) item.movies.add(statement.movie);
    if (statement.seasonId !== undefined) {
      const parents = item.seasons.get(statement.seasonId) ?? new Set<number>();
      if (statement.parentTv !== undefined) parents.add(statement.parentTv);
      item.seasons.set(statement.seasonId, parents);
    }
  }

  const byWork = new Map<
    string,
    { work: MappedWork; name: string; candidates: Map<string, Candidate> }
  >();
  const sortedItems = [...items.entries()].sort(([a], [b]) => itemNumber(a) - itemNumber(b));
  for (const [qid, item] of sortedItems) {
    const targets: TmdbTarget[] = [];
    if (item.seasons.size > 0) {
      // A season item: the series of the item itself, otherwise the one of its parent (P179).
      for (const [seasonId, parents] of item.seasons) {
        const series = item.tvs.size > 0 ? item.tvs : parents;
        for (const tmdbId of series)
          targets.push({ kind: 'tv', tmdbId, season: null, seasonId, offset: null });
      }
    } else {
      for (const tmdbId of item.tvs)
        targets.push({ kind: 'tv', tmdbId, season: null, seasonId: null, offset: null });
    }
    for (const tmdbId of item.movies)
      targets.push({ kind: 'movie', tmdbId, season: null, seasonId: null, offset: null });

    for (const key of [...item.keys].sort(byKeyOrder)) {
      const work = works.get(key);
      if (work === undefined) continue;
      for (const target of targets)
        collect(byWork, work, nameOf(key), { target, ref: `wikidata:${qid}` });
    }
  }
  return resolve('wikidata', byWork);
};

const keyRank = (key: string): number => KEY_ORDER.indexOf(key.split(':')[0] as WikidataKey);
const byKeyOrder = (a: string, b: string): number => keyRank(a) - keyRank(b) || a.localeCompare(b);
/** Names sort by key order first: `0mal:1` < `1anilist:1`, the rank is stripped in the sample. */
const nameOf = (key: string): string => `${keyRank(key)}${key}`;

const integer = (text: string): number | null => (/^\d+$/.test(text) ? Number(text) : null);

/** Anime-Lists entries to one `mapping` link per work, by the AniDB id (V-03 § 15.3). */
export const buildAnimeListsLinks = (
  file: AnimeListsFile,
  works: ReadonlyMap<string, MappedWork>,
): BuiltMappingLinks => {
  const ref = `anime-lists:${file.sha256}`;
  let multipleMovies = 0;
  let seasonZeroMoviesSkipped = 0;
  const byWork = new Map<
    string,
    { work: MappedWork; name: string; candidates: Map<string, Candidate> }
  >();
  for (const entry of file.entries) {
    const work = works.get(`anidb:${entry.anidbId}`);
    if (work === undefined) continue;
    let target: TmdbTarget;
    if (entry.tmdbTv !== null) {
      const season = integer(entry.tmdbSeason);
      // `a`: absolute numbering, the whole series without a season.
      target =
        season === null
          ? { kind: 'tv', tmdbId: entry.tmdbTv, season: null, seasonId: null, offset: null }
          : {
              kind: 'tv',
              tmdbId: entry.tmdbTv,
              season,
              seasonId: null,
              offset: integer(entry.tmdbOffset) ?? 0,
            };
      const movieLike = work.type === 'MOVIE' || (work.type === 'SPECIAL' && work.episodes === 1);
      if (movieLike && season === 0) {
        seasonZeroMoviesSkipped += 1;
        continue;
      }
    } else {
      const [movie] = entry.tmdbMovies;
      if (movie === undefined) continue;
      if (entry.tmdbMovies.length > 1) multipleMovies += 1;
      target = { kind: 'movie', tmdbId: movie, season: null, seasonId: null, offset: null };
    }
    collect(byWork, work, nameOf(`anidb:${entry.anidbId}`), { target, ref });
  }
  return { ...resolve('mapping', byWork), multipleMovies, seasonZeroMoviesSkipped };
};
