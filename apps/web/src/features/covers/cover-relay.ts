// MangaDex cover relay (D-45, ADR-018 amended by V-07, specs 7.6):
// `/img/md/{sig}/{mangaId}/{fileName}.{256|512}.jpg`, outside the matcher of proxy.ts.
// - path shape and HMAC signature checked, otherwise 404 (NFR-SEC-06): our domain serves only the
//   covers the API signed for accepted works;
// - outgoing call with the User-Agent of MANGADEX_USER_AGENT only: no IP, Referer, cookie or Via
//   of the visitor (NFR-RGPD-01);
// - MangaDex placeholder (private/no-store), non-200, non-image or over 2 MB → 502 no-store, and
//   the front shows the neutral image (CAT-03 CA2);
// - otherwise cached by Vercel's CDN for a year and by the browser for 30 days.
import { COVER_SIZES, verifyCoverSignature } from '@torii/shared';

export const MAX_COVER_BYTES = 2 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 10_000;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const MANGA_ID = new RegExp(`^${UUID}$`);
/** `{uuid}.{ext}.{size}.jpg`: MangaDex thumbnails are always JPEG (V-07 § 6). */
const COVER_FILE = new RegExp(
  `^(${UUID}\\.(?:jpg|jpeg|png|gif|webp))\\.(${COVER_SIZES.join('|')})\\.jpg$`,
);

export interface CoverRelayParams {
  readonly sig: string;
  readonly mangaId: string;
  readonly file: string;
}

export interface CoverRelayConfig {
  readonly imageProxySecret: string;
  readonly userAgent: string | undefined;
}

const empty = (status: 404 | 502): Response =>
  new Response(null, { status, headers: { 'cache-control': 'no-store' } });

/** Reads at most `limit` bytes; null when the body is larger. */
const readBounded = async (body: ReadableStream<Uint8Array>, limit: number) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

const isServableImage = (response: Response): boolean => {
  const type = response.headers.get('content-type')?.toLowerCase() ?? '';
  const cacheControl = response.headers.get('cache-control')?.toLowerCase() ?? '';
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  return (
    response.status === 200 &&
    response.body !== null &&
    type.startsWith('image/') &&
    // SVG can carry scripts: never served from our origin.
    !type.startsWith('image/svg') &&
    !cacheControl.includes('private') &&
    !cacheControl.includes('no-store') &&
    declaredLength <= MAX_COVER_BYTES
  );
};

export const relayCover = async (
  params: CoverRelayParams,
  config: CoverRelayConfig,
): Promise<Response> => {
  const match = COVER_FILE.exec(params.file);
  const fileName = match?.[1];
  const size = match?.[2];
  if (fileName === undefined || size === undefined || !MANGA_ID.test(params.mangaId))
    return empty(404);
  if (
    !(await verifyCoverSignature(config.imageProxySecret, params.mangaId, fileName, params.sig))
  ) {
    return empty(404);
  }
  if (config.userAgent === undefined) return empty(502);

  let upstream: Response;
  try {
    // A new header set: nothing of the visitor's request is reused.
    upstream = await fetch(
      `https://uploads.mangadex.org/covers/${params.mangaId}/${fileName}.${size}.jpg`,
      {
        headers: { 'user-agent': config.userAgent },
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      },
    );
  } catch {
    return empty(502);
  }
  if (!isServableImage(upstream) || upstream.body === null) {
    await upstream.body?.cancel();
    return empty(502);
  }
  const bytes = await readBounded(upstream.body, MAX_COVER_BYTES).catch(() => null);
  if (bytes === null) return empty(502);

  return new Response(bytes, {
    status: 200,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'image/jpeg',
      'cache-control': 'public, max-age=2592000',
      'cdn-cache-control': 'public, max-age=31536000',
      'x-content-type-options': 'nosniff',
    },
  });
};
