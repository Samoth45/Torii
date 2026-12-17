// Pause of a source after it refused us (specs 4.4): MangaDex 429 or 403 (V-07 § 4), later Tenrai
// and TMDB 429. While the key `{prefix}:pause:{source}` exists, the adapter does not call the
// source: it serves the servable cache, or answers SOURCE_UNAVAILABLE.
import type { OutboundSource } from './outbound-tokens.js';

/** MangaDex documents no duration for its 429 and 403: 60 s (V-07, E-48). */
export const MANGADEX_PAUSE_SECONDS = 60;

/** Shortest pause after a Tenrai 429, and the pause without `Retry-After` (specs 4.4, V-08 § 6). */
export const JIKAN_MIN_PAUSE_SECONDS = 60;

/**
 * Pause after a Tenrai 429: its `Retry-After` (seconds or HTTP date), 60 s at least, 60 s when the
 * header is missing or unreadable.
 */
export const jikanPauseSeconds = (retryAfter: string | null | undefined, now: number): number => {
  if (retryAfter === null || retryAfter === undefined || retryAfter.trim() === '') {
    return JIKAN_MIN_PAUSE_SECONDS;
  }
  const value = retryAfter.trim();
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1_000);
  return Number.isFinite(seconds)
    ? Math.max(JIKAN_MIN_PAUSE_SECONDS, seconds)
    : JIKAN_MIN_PAUSE_SECONDS;
};

export interface SourcePause {
  /** False when Redis is down: no outbound token is given then anyway (SRC-06). Never throws. */
  isPaused(source: OutboundSource): Promise<boolean>;
  /** Sets the pause key with a TTL of `seconds`. Never throws. */
  pause(source: OutboundSource, seconds: number): Promise<void>;
}

export const SOURCE_PAUSE = Symbol('SOURCE_PAUSE');
