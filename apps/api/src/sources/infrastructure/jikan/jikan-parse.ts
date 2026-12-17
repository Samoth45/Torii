// Reading of the Jikan v4 contract (specs 6.3, V-08 § 5). Only the fields Torii uses are read:
// the schemas drop every other one, the fields Tenrai adds (`moreinfo`, `favorites`, `images`,
// `media_type`) and the `_fixture` header included. An item of the wrong shape is skipped.
import { relationTypeSchema } from '@torii/shared';
import type { AnimeCharacter, AnimeStaffMember, RelationType } from '@torii/shared';
import { z } from 'zod';

import type {
  AnimeEnrichmentRecord,
  SourceRelation,
} from '../../application/ports/anime-enrichment-source.js';

const malIdSchema = z.number().int().positive();
const nameSchema = z.string().trim().min(1);

const listOf = <T extends z.ZodType>(item: T) =>
  z.array(z.unknown()).transform((items) =>
    items.flatMap((value) => {
      const parsed = item.safeParse(value);
      return parsed.success ? [parsed.data] : [];
    }),
  );

const fullSchema = z.object({
  data: z.object({
    titles: listOf(z.object({ type: z.string(), title: nameSchema })).catch([]),
    synopsis: z.string().nullable().catch(null),
    relations: listOf(
      z.object({
        relation: z.string(),
        entry: listOf(
          z.object({ mal_id: malIdSchema, type: z.enum(['anime', 'manga']), name: nameSchema }),
        ),
      }),
    ).catch([]),
  }),
});

const charactersSchema = z.object({
  data: listOf(
    z.object({
      character: z.object({ mal_id: malIdSchema, name: nameSchema }),
      role: z.string(),
    }),
  ),
});

const staffSchema = z.object({
  data: listOf(
    z.object({
      person: z.object({ mal_id: malIdSchema, name: nameSchema }),
      positions: z.array(z.string()).catch([]),
    }),
  ),
});

/** `Side Story` → `side_story`, `Spin-Off` → `spin_off`; a type the contract adds → `other`. */
export const relationTypeOf = (relation: string): RelationType =>
  relationTypeSchema.safeParse(
    relation
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_'),
  ).data ?? 'other';

/** MyAnimeList credit appended to rewritten synopses: the source is credited elsewhere (LEG-04). */
const MAL_REWRITE = /\s*\[Written by MAL Rewrite\]\s*/g;

export const cleanSynopsis = (synopsis: string | null): string | null => {
  const text = synopsis?.replace(MAL_REWRITE, ' ').trim() ?? '';
  return text === '' ? null : text;
};

/** Null when the body is not an anime of the contract. */
export const parseFull = (json: unknown): AnimeEnrichmentRecord | null => {
  const full = fullSchema.safeParse(json);
  if (!full.success) return null;
  const { titles, synopsis, relations } = full.data.data;
  const titleOf = (type: string): string | undefined =>
    titles.find((title) => title.type === type)?.title;
  const en = titleOf('English');
  const fr = titleOf('French');
  return {
    titles: { ...(en === undefined ? {} : { en }), ...(fr === undefined ? {} : { fr }) },
    synopsis: cleanSynopsis(synopsis),
    relations: relations.flatMap(({ relation, entry }) =>
      entry.map((item): SourceRelation => ({
        type: relationTypeOf(relation),
        mediaType: item.type,
        malId: item.mal_id,
        name: item.name,
      })),
    ),
  };
};

export const parseCharacters = (json: unknown): AnimeCharacter[] | null => {
  const list = charactersSchema.safeParse(json);
  if (!list.success) return null;
  return list.data.data.map(({ character, role }) => ({
    name: character.name,
    role: role.trim().toLowerCase() === 'main' ? 'main' : 'supporting',
  }));
};

export const parseStaff = (json: unknown): AnimeStaffMember[] | null => {
  const list = staffSchema.safeParse(json);
  if (!list.success) return null;
  return list.data.data.map(({ person, positions }) => ({ name: person.name, positions }));
};
