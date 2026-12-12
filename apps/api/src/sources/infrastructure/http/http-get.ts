// The only way adapters reach a source: a GET that answers status, content type and raw body.
// The live transport uses fetch; the fixtures transport (SOURCES_MODE=fixtures, CI) answers
// recorded responses, so the same adapter code runs on both (NFR-MAINT-02).

export interface HttpReply {
  readonly status: number;
  readonly contentType: string | null;
  readonly body: string;
}

export type HttpGet = (
  url: string,
  headers: Readonly<Record<string, string>>,
) => Promise<HttpReply>;

/** Wait for a source answer (specs 4.4 sets 5 s for Tenrai; the same bound holds for MangaDex). */
export const SOURCE_TIMEOUT_MS = 5_000;

/**
 * Sends only the headers given (never a visitor header, never `Via`, V-07 § 4) and follows no
 * redirect. Throws on a network error or a timeout: the adapter reports it.
 */
export const liveHttpGet: HttpGet = async (url, headers) => {
  const response = await fetch(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    body: await response.text(),
  };
};
