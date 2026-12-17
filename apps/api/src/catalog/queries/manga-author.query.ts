// GET /manga/authors/:mangadexAuthorId (specs 4.3, CAT-05, T-306): the works an author or artist
// contributed to, with their roles. MangaDex gives no total order: every work is read (up to
// AUTHOR_MAX_WORKS) and sorted here, ties broken by MangaDex id, so pages never overlap.
import { SEARCH_PAGE_SIZE, err, mangaWorkId, ok } from '@torii/shared';
import type {
  AuthorSort,
  MangaAuthorQuery as MangaAuthorOptions,
  MangaAuthorResponse,
  MangaAuthorWork,
  MangaRole,
  Result,
} from '@torii/shared';

import type { MangaLookup, MangaView } from '../../sources/index.js';
import { toMangaSummary } from './manga-summary.js';
import type { MangaWorks } from './manga-works.sql.js';

const rolesOf = (view: MangaView, personId: string): MangaRole[] => [
  ...(view.authors.some((person) => person.id === personId) ? (['author'] as const) : []),
  ...(view.artists.some((person) => person.id === personId) ? (['artist'] as const) : []),
];

/** Highest first, unknown values last, then MangaDex id: a total order. */
const descending =
  (value: (view: MangaView) => number | null) =>
  (a: MangaView, b: MangaView): number => {
    const left = value(a);
    const right = value(b);
    if (left !== right) {
      if (left === null) return 1;
      if (right === null) return -1;
      return right - left;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  };

const byYear = descending((view) => view.year);
const byRating = descending((view) => view.rating);

/** An explicit choice, not a lookup by a request value (CodeQL js/unvalidated-dynamic-method-call). */
const orderOf = (sort: AuthorSort): ((a: MangaView, b: MangaView) => number) =>
  sort === 'rating' ? byRating : byYear;

export class MangaAuthorQuery {
  constructor(
    private readonly lookup: MangaLookup,
    private readonly works: MangaWorks,
    private readonly now: () => number = Date.now,
  ) {}

  async execute(
    authorId: string,
    options: MangaAuthorOptions,
  ): Promise<Result<MangaAuthorResponse, 'AUTHOR_NOT_FOUND' | 'SOURCE_UNAVAILABLE'>> {
    const id = authorId.toLowerCase();
    const author = await this.lookup.author(id);
    if ('error' in author) return err(author.error);
    if (author.value === null) return err('AUTHOR_NOT_FOUND');
    const found = await this.lookup.authorWorks(id, { allowErotica: options.erotica });
    if ('error' in found) return err(found.error);
    const rows = await this.works.rowsOf(found.value.map((view) => mangaWorkId(view.id)));
    const now = this.now();
    const works: { view: MangaView; work: MangaAuthorWork }[] = found.value.flatMap((view) => {
      const row = rows.get(mangaWorkId(view.id));
      const roles = rolesOf(view, id);
      // Excluded works never show (DISC-07); a work without the person's role is not theirs.
      if (row?.state === 'excluded' || roles.length === 0) return [];
      return [{ view, work: { ...toMangaSummary(view, row, now), roles } }];
    });
    const order = orderOf(options.sort);
    works.sort((a, b) => order(a.view, b.view));
    const start = (options.page - 1) * SEARCH_PAGE_SIZE;
    return ok({
      author: { id: author.value.id, name: author.value.name },
      results: works.slice(start, start + SEARCH_PAGE_SIZE).map(({ work }) => work),
      page: options.page,
      hasMore: works.length > start + SEARCH_PAGE_SIZE,
    });
  }
}
