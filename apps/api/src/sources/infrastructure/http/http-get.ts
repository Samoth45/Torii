// The only way adapters reach a source: a GET that answers status, content type and raw body.
// The live transport uses fetch; the fixtures transport (SOURCES_MODE=fixtures, CI) answers
// recorded responses, so the same adapter code runs on both (NFR-MAINT-02).

export interface HttpReply {
  readonly status: number;
  readonly contentType: string | null;
  readonly body: string;
  /** `Retry-After` of a 429 (Tenrai, specs 4.4), as sent: seconds or an HTTP date. */
  readonly retryAfter?: string | null;
}

export type HttpGet = (
  url: string,
  headers: Readonly<Record<string, string>>,
) => Promise<HttpReply>;

/** Wait for a source answer (specs 4.4 sets 5 s for Tenrai; the same bound holds for MangaDex). */
export const SOURCE_TIMEOUT_MS = 5_000;

/**
 * The members of the fetch `Response` read here, typed locally. The Vercel build does not resolve
 * `undici-types`, where @types/node takes the fetch types from: `Response` is an empty interface
 * there (deploy-staging of 12/12/2026). `pnpm typecheck` checks this case (`tsconfig.vercel.json`).
 */
export interface FetchResponse {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  text(): Promise<string>;
}

/**
 * Sends only the headers given (never a visitor header, never `Via`, V-07 § 4) and follows no
 * redirect. Throws on a network error or a timeout: the adapter reports it.
 */
export const liveHttpGet: HttpGet = async (url, headers) => {
  const response = (await fetch(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  })) as unknown as FetchResponse;
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    retryAfter: response.headers.get('retry-after'),
    body: await response.text(),
  };
};
