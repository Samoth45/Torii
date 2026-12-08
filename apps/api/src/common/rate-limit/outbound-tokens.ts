// Port of the outbound tokens (SRC-06, ADR-017, specs 4.4): one quota per source, shared by every
// instance of the API, below the documented limit of the source.
export type OutboundSource = 'mangadex' | 'jikan' | 'tmdb';

/** Calls per second (specs 4.4): MangaDex documents ~5, Tenrai 4, TMDB ~40. */
export const OUTBOUND_LIMITS: Readonly<Record<OutboundSource, number>> = {
  mangadex: 4,
  jikan: 2,
  tmdb: 20,
};

/** Without a token after this wait, the caller serves the cache or answers SOURCE_UNAVAILABLE. */
export const OUTBOUND_WAIT_MS = 2_000;

export interface OutboundTokens {
  /**
   * Waits for a token of the source, at most OUTBOUND_WAIT_MS. False: do not call the source. Redis
   * down also gives false: the limit holds in every case (SRC-06), so the source is not called.
   */
  acquire(source: OutboundSource): Promise<boolean>;
}

export const OUTBOUND_TOKENS = Symbol('OUTBOUND_TOKENS');
