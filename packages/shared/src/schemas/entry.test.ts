import { describe, expect, it } from 'vitest';

import { entryFieldSchemas, localEntrySchema, serverEntrySchema } from './entry.js';

const NEVER = {
  status: 0,
  progress: 0,
  score: 0,
  startedOn: 0,
  finishedOn: 0,
  repeatCount: 0,
  isFavorite: 0,
  comment: 0,
};

const entry = {
  workId: '0190a8b2-7c3e-7f00-8000-000000000001',
  mediaType: 'anime',
  status: 'current',
  progress: 3,
  score: null,
  startedOn: '2026-11-01',
  finishedOn: null,
  repeatCount: 0,
  isFavorite: false,
  comment: null,
  fieldUpdatedAt: NEVER,
  deletedAt: null,
  updatedAt: 1_764_000_000_000,
};

/** Error codes of a failed parse (the schemas carry codes, never message text). */
const codes = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe('entry schema', () => {
  it('[LIST-02] unknown status is rejected', () => {
    const result = localEntrySchema.safeParse({ ...entry, status: 'watching' });
    expect(result.success).toBe(false);
    expect(codes(result)).toEqual(['STATUS_INVALID']);
    expect(codes(entryFieldSchemas.status.safeParse('watching'))).toEqual(['STATUS_INVALID']);
  });

  it('[LIST-02] every status of the specs is accepted', () => {
    for (const status of ['current', 'completed', 'paused', 'dropped', 'planning', 'repeating']) {
      expect(localEntrySchema.safeParse({ ...entry, status }).success).toBe(true);
    }
  });

  it('[LIST-04] score must be an integer between 1 and 10', () => {
    for (const score of [1, 7, 10]) {
      expect(localEntrySchema.safeParse({ ...entry, score }).success).toBe(true);
    }
    for (const score of [0, 11, 7.5, -1, '7']) {
      const result = localEntrySchema.safeParse({ ...entry, score });
      expect(codes(result), String(score)).toEqual(['SCORE_OUT_OF_RANGE']);
    }
    expect(codes(entryFieldSchemas.score.safeParse(11))).toEqual(['SCORE_OUT_OF_RANGE']);
  });

  it('[LIST-04] an entry may have no score', () => {
    expect(localEntrySchema.safeParse({ ...entry, score: null }).success).toBe(true);
    expect(entryFieldSchemas.score.safeParse(null).success).toBe(true);
  });

  it('[LIST-05] finished date before started date is rejected', () => {
    const result = localEntrySchema.safeParse({
      ...entry,
      startedOn: '2026-11-10',
      finishedOn: '2026-11-09',
    });
    expect(codes(result)).toEqual(['DATES_INCONSISTENT']);
  });

  it('[LIST-05] same day, open or missing dates are accepted', () => {
    for (const [startedOn, finishedOn] of [
      ['2026-11-10', '2026-11-10'],
      ['2026-11-10', null],
      [null, '2026-11-10'],
      [null, null],
    ]) {
      expect(localEntrySchema.safeParse({ ...entry, startedOn, finishedOn }).success).toBe(true);
    }
    expect(localEntrySchema.safeParse({ ...entry, startedOn: '2026-02-30' }).success).toBe(false);
  });

  it('[LIST-09] comment longer than 2000 characters is rejected', () => {
    const result = localEntrySchema.safeParse({ ...entry, comment: 'a'.repeat(2001) });
    expect(codes(result)).toEqual(['COMMENT_TOO_LONG']);
    expect(codes(entryFieldSchemas.comment.safeParse('a'.repeat(2001)))).toEqual([
      'COMMENT_TOO_LONG',
    ]);
  });

  it('[LIST-09] comment of 2000 characters is accepted, counted like Postgres char_length', () => {
    expect(localEntrySchema.safeParse({ ...entry, comment: 'a'.repeat(2000) }).success).toBe(true);
    // 2000 emoji = 4000 UTF-16 code units but 2000 characters for Postgres.
    expect(localEntrySchema.safeParse({ ...entry, comment: '🌸'.repeat(2000) }).success).toBe(true);
    expect(localEntrySchema.safeParse({ ...entry, comment: '🌸'.repeat(2001) }).success).toBe(
      false,
    );
  });

  it('[LIST-04] server entry validates the score like the local entry, plus version', () => {
    expect(serverEntrySchema.parse({ ...entry, version: 12 })).toEqual({ ...entry, version: 12 });
    expect(serverEntrySchema.safeParse(entry).success).toBe(false);
    expect(codes(serverEntrySchema.safeParse({ ...entry, score: 0, version: 1 }))).toEqual([
      'SCORE_OUT_OF_RANGE',
    ]);
  });
});
