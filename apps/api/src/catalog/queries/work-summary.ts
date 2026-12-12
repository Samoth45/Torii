// Columns and mapping of an anime `WorkSummary` (specs 3.2), shared by the catalog queries.
// Aliases: `w` = app.works, `e` = app.anime_dataset_entries. Missing values are omitted, never null.
import { sql } from 'drizzle-orm';
import { DATASET_PLACEHOLDER_IMAGES, animeFormatSchema, seasonSchema } from '@torii/shared';
import type { WorkSummary } from '@torii/shared';

export const workSummaryColumns = sql`
  w.id, w.media_type, w.state, w.content_rating, w.merged_into,
  floor(extract(epoch from w.updated_at) * 1000)::float8 as updated_at,
  e.default_title, e.type, e.episodes, e.duration_seconds, e.year, e.season, e.picture_url, e.tags`;

export type WorkSummaryRow = {
  readonly id: string;
  readonly media_type: string;
  readonly state: string;
  readonly content_rating: string;
  readonly merged_into: string | null;
  readonly updated_at: number;
  readonly default_title: string;
  readonly type: string | null;
  readonly episodes: number | null;
  readonly duration_seconds: number | null;
  readonly year: number | null;
  readonly season: string | null;
  readonly picture_url: string | null;
  readonly tags: string[];
};

const positive = (value: number | null): number | undefined =>
  value !== null && value > 0 ? value : undefined;

/** Lower-case dataset value (`TV` → `tv`) when it belongs to the enum, otherwise omitted. */
const lowerEnum = <T extends string>(
  schema: { safeParse(value: unknown): { success: boolean; data?: T } },
  value: string | null,
): T | undefined => (value === null ? undefined : schema.safeParse(value.toLowerCase()).data);

export const toWorkSummary = (row: WorkSummaryRow): WorkSummary => {
  const format = lowerEnum(animeFormatSchema, row.type);
  const season = lowerEnum(seasonSchema, row.season);
  const total = positive(row.episodes);
  const durationSeconds = positive(row.duration_seconds);
  const imageUrl =
    row.picture_url === null || DATASET_PLACEHOLDER_IMAGES.has(row.picture_url)
      ? undefined
      : row.picture_url;
  return {
    id: row.id,
    mediaType: row.media_type,
    defaultTitle: row.default_title,
    ...(imageUrl === undefined ? {} : { imageUrl }),
    ...(format === undefined ? {} : { format }),
    ...(total === undefined ? {} : { total }),
    ...(durationSeconds === undefined ? {} : { durationSeconds }),
    ...(row.year === null ? {} : { year: row.year }),
    ...(season === undefined ? {} : { season }),
    tags: row.tags,
    contentRating: row.content_rating as WorkSummary['contentRating'],
    state: row.state as WorkSummary['state'],
    updatedAt: row.updated_at,
  };
};
