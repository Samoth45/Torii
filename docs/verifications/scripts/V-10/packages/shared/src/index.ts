import { z } from 'zod';

/** Statut de suivi d'une œuvre (sous-ensemble, pour la vérification V-10). */
export const listStatusSchema = z.enum(['planned', 'current', 'completed', 'paused', 'dropped']);
export type ListStatus = z.infer<typeof listStatusSchema>;

export const listEntrySchema = z.object({
  workId: z.uuid(),
  status: listStatusSchema,
  progress: z.int().nonnegative(),
});
export type ListEntry = z.infer<typeof listEntrySchema>;

export type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };

export function parseListEntry(input: unknown): Result<ListEntry> {
  const parsed = listEntrySchema.safeParse(input);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: parsed.error.message };
}

export function formatProgress(entry: ListEntry, total?: number): string {
  return total === undefined ? `${entry.progress}` : `${entry.progress}/${total}`;
}
