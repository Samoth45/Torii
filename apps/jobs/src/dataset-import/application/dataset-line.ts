// One line of the dataset JSONL (V-01 § 2, § 3): the metadata line (line 1) or an entry.
import { createHash } from 'node:crypto';

import { unknownImageHost } from './image-hosts.js';
import { toSourceId } from './url-patterns.js';

export interface ReleaseMetadata {
  /** `YYYY-WW`, read in the `$schema` URL (e.g. `…/refs/tags/2026-47/…`). */
  readonly release: string;
  readonly lastUpdate: string;
}

/** A row of `anime_dataset_load_entries` (2.4). */
export interface LoadEntry {
  readonly lineNo: number;
  readonly sources: readonly string[];
  readonly sourceIds: readonly string[];
  readonly malIds: readonly string[];
  readonly fingerprint: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface ParsedEntry {
  readonly entry: LoadEntry;
  /** URLs of `sources` and `relatedAnime`. */
  readonly urls: number;
  readonly unmatchedUrls: number;
  readonly unknownImageHosts: readonly string[];
}

const RELEASE_IN_SCHEMA = /\/refs\/tags\/(\d{4}-\d{2})\//;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const parseMetadataLine = (line: string): ReleaseMetadata | null => {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(json) || typeof json['$schema'] !== 'string') return null;
  const release = RELEASE_IN_SCHEMA.exec(json['$schema'])?.[1];
  const lastUpdate = json['lastUpdate'];
  if (release === undefined || typeof lastUpdate !== 'string') return null;
  return { release, lastUpdate };
};

/** JSON with the keys of every object sorted, arrays in their order (D-38). */
export const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isRecord(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

export const fingerprintOf = (payload: Readonly<Record<string, unknown>>): string =>
  createHash('sha256').update(stableStringify(payload), 'utf8').digest('hex');

/** An entry line; throws when the line is not a dataset entry (the import then fails). */
export const parseEntryLine = (line: string, lineNo: number): ParsedEntry => {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    throw new Error(`Dataset line ${lineNo} is not JSON`);
  }
  if (
    !isRecord(json) ||
    typeof json['title'] !== 'string' ||
    !Array.isArray(json['sources']) ||
    json['sources'].length === 0
  )
    throw new Error(`Dataset line ${lineNo} is not an entry`);

  const sources = strings(json['sources']);
  const related = strings(json['relatedAnime']);
  const sourceIds = sources.map(toSourceId).filter((id): id is string => id !== null);
  const unmatchedRelated = related.filter((url) => toSourceId(url) === null).length;
  const malIds = [
    ...new Set(sourceIds.filter((id) => id.startsWith('mal:')).map((id) => id.slice(4))),
  ];
  const hosts = new Set(
    [json['picture'], json['thumbnail']]
      .filter((url): url is string => typeof url === 'string')
      .map(unknownImageHost)
      .filter((host): host is string => host !== null),
  );
  const { score: _score, ...withoutScore } = json;
  return {
    entry: {
      lineNo,
      sources,
      sourceIds,
      malIds,
      fingerprint: fingerprintOf(withoutScore),
      payload: json,
    },
    urls: sources.length + related.length,
    unmatchedUrls: sources.length - sourceIds.length + unmatchedRelated,
    unknownImageHosts: [...hosts],
  };
};
