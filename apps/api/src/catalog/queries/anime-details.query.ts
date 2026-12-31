// GET /anime/:id (specs 4.3): the dataset entry and our decisions, without enrichment (CAT-01).
// The state decides the answer: excluded → WORK_NOT_FOUND; merged and retired stay readable.
import { sql } from 'drizzle-orm';
import type { Db } from '@torii/db';
import { err, ok, toSourceId } from '@torii/shared';
import { animeStatusSchema } from '@torii/shared';
import type {
  AnimeDetails,
  AnimeDetailsQuery as AnimeDetailsQueryParams,
  AnimeRelation,
  AnimeStatus,
  Result,
} from '@torii/shared';

import { companyDisplayName } from './company-names.js';
import { toWorkSummary, workSummaryColumns } from './work-summary.js';
import type { WorkSummaryRow } from './work-summary.js';

type DetailsRow = WorkSummaryRow & {
  readonly synonyms: string[];
  readonly status: string | null;
  readonly studios: string[];
  readonly studio_slugs: string[];
  readonly producers: string[];
  readonly producer_keys: string[];
  readonly related_urls: string[];
  readonly score: number | null;
  /** `e.tags` without the hidden structure tags (T-313). */
  readonly visible_tags: string[];
};

type RelatedRow = WorkSummaryRow & {
  readonly source: string;
  readonly value: string;
};

/** `?erotica=1` (DISC-07): erotic related works are listed. */
export type AnimeDetailsOptions = AnimeDetailsQueryParams;

export class AnimeDetailsQuery {
  constructor(private readonly db: Db) {}

  async execute(id: string, options: AnimeDetailsOptions): Promise<Result<AnimeDetails>> {
    const [row] = await this.db.execute<DetailsRow>(sql`
      select ${workSummaryColumns}, e.synonyms, e.status, e.studios, e.producers, e.related_urls,
        app.normalize_array(e.studios) as studio_slugs,
        app.normalize_array(e.producers) as producer_keys,
        s.score::float8 as score,
        array(select t.tag from unnest(e.tags) with ordinality t(tag, n)
              where not exists (select 1 from app.tag_classifications c
                                where c.source = 'anime_dataset' and c.tag = t.tag and c.hidden)
              order by t.n) as visible_tags
      from app.works w
      join app.anime_dataset_entries e on e.work_id = w.id
      left join app.anime_dataset_scores s on s.work_id = w.id
      where w.id = ${id} and w.media_type = 'anime'`);
    if (row === undefined || row.state === 'excluded') return err('WORK_NOT_FOUND');

    const status: AnimeStatus | undefined =
      row.status === null ? undefined : animeStatusSchema.safeParse(row.status.toLowerCase()).data;
    return ok({
      ...toWorkSummary(row),
      // Hidden structure tags (`japanese production`, `present`…) never show on the page (T-313).
      tags: row.visible_tags,
      mediaType: 'anime',
      synonyms: row.synonyms,
      ...(status === undefined ? {} : { status }),
      // Two spellings of one studio (accents) lead to one page: listed once.
      studios: row.studios
        .map((name, index) => {
          const slug = row.studio_slugs[index] ?? name;
          return { slug, name: companyDisplayName(name, slug) };
        })
        .filter(({ slug }, index) => row.studio_slugs.indexOf(slug) === index),
      producers: row.producers.map((name, index) =>
        companyDisplayName(name, row.producer_keys[index] ?? name),
      ),
      ...(row.score === null ? {} : { score: row.score }),
      ...(row.merged_into === null ? {} : { mergedInto: row.merged_into }),
      relations: await this.relations(row.id, row.related_urls, options),
    });
  }

  /**
   * `relatedAnime` URLs resolved through `external_ids`, in the order of the dataset (CAT-04).
   * A merged work gives way to its target. Unknown URLs, excluded works, the work itself and,
   * without `erotica`, erotic works are left out; a work reached by several URLs appears once.
   */
  private async relations(
    workId: string,
    urls: readonly string[],
    options: AnimeDetailsOptions,
  ): Promise<AnimeRelation[]> {
    const ids = urls.flatMap((url) => {
      const sourceId = toSourceId(url);
      if (sourceId === null) return [];
      const at = sourceId.indexOf(':');
      return [{ source: sourceId.slice(0, at), value: sourceId.slice(at + 1) }];
    });
    if (ids.length === 0) return [];

    const values = sql.join(
      ids.map(({ source, value }) => sql`(${source}, ${value})`),
      sql`, `,
    );
    const rows = await this.db.execute<RelatedRow>(sql`
      select v.source, v.value, ${workSummaryColumns}
      from (values ${values}) v(source, value)
      join app.external_ids x
        on x.media_type = 'anime' and x.source = v.source and x.value = v.value
      join app.works linked on linked.id = x.work_id
      join app.works w on w.id = coalesce(linked.merged_into, linked.id)
      join app.anime_dataset_entries e on e.work_id = w.id
      where w.state <> 'excluded' and w.id <> ${workId}
        ${options.erotica ? sql`` : sql`and w.content_rating <> 'erotica'`}`);

    const byId = new Map(rows.map((related) => [`${related.source}:${related.value}`, related]));
    const seen = new Set<string>();
    const relations: AnimeRelation[] = [];
    for (const { source, value } of ids) {
      const related = byId.get(`${source}:${value}`);
      if (related === undefined || seen.has(related.id)) continue;
      seen.add(related.id);
      relations.push({ type: null, work: toWorkSummary(related) });
    }
    return relations;
  }
}
