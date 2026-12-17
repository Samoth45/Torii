// "Disabled" variant of any source port (SRC-04, specs 6.3): every method answers its "absent"
// value (null, empty list) without calling anything and without error, so the pages that use the
// source still render. For ports whose methods each answer a Result (MangaSource); the anime
// enrichment port answers parts and has its own variant (T-307).
import { ok } from '@torii/shared';
import type { ErrorCode, Result } from '@torii/shared';

type SourceMethod = (...args: never[]) => Promise<Result<unknown, ErrorCode>>;

/** The success value of a port method. */
type AbsentValue<M> = M extends (...args: never[]) => Promise<Result<infer T, ErrorCode>>
  ? T
  : never;

/** The "absent" answer of each method of the port. */
export type AbsentAnswers<P> = { readonly [K in keyof P]: AbsentValue<P[K]> };

export const disabledSource = <P extends { [K in keyof P]: SourceMethod }>(
  absent: AbsentAnswers<P>,
): P => {
  const methods: Record<string, () => Promise<Result<unknown, ErrorCode>>> = {};
  for (const name of Object.keys(absent) as (keyof P & string)[]) {
    methods[name] = () => Promise.resolve(ok(absent[name]));
  }
  return methods as unknown as P;
};
