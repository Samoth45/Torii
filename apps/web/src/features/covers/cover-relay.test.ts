import { signCoverPath } from '@torii/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../../app/img/md/[sig]/[mangaId]/[file]/route';
import { MAX_COVER_BYTES } from './cover-relay';

const IMAGE_PROXY_SECRET = 'secret-image-0123456789abcdef0123456789';
const USER_AGENT = 'Torii-dev/0.1 (contact)';
const mangaId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const fileName = 'f0e1d2c3-b4a5-4968-8776-655443322110.jpg';
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('APP_ENV', 'dev');
  vi.stubEnv('API_ORIGIN', 'http://localhost:4000');
  vi.stubEnv('PROXY_SECRET', 'secret-proxy-0123456789abcdef0123456789');
  vi.stubEnv('IMAGE_PROXY_SECRET', IMAGE_PROXY_SECRET);
  vi.stubEnv('MANGADEX_USER_AGENT', USER_AGENT);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(
    new Response(jpeg, {
      status: 200,
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=1209600' },
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const visitorHeaders = {
  cookie: 'sid=visitor-session',
  referer: 'https://torii.example/manga/abc',
  'user-agent': 'Visitor-Browser/1.0',
  'x-forwarded-for': '198.51.100.4',
  'x-real-ip': '198.51.100.4',
  'accept-language': 'fr-FR',
  via: '1.1 visitor-proxy',
};

const relay = async (params: { sig: string; mangaId: string; file: string }) => {
  const url = `https://torii.example/img/md/${params.sig}/${params.mangaId}/${params.file}`;
  return GET(new Request(url, { headers: visitorHeaders }), { params: Promise.resolve(params) });
};

const signedParams = async (size = 256) => ({
  sig: await signCoverPath(IMAGE_PROXY_SECRET, mangaId, fileName),
  mangaId,
  file: `${fileName}.${size}.jpg`,
});

describe('MangaDex cover relay', () => {
  it('[NFR-RGPD-01] cover proxy forwards no visitor header to MangaDex', async () => {
    const response = await relay(await signedParams(512));

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`https://uploads.mangadex.org/covers/${mangaId}/${fileName}.512.jpg`);
    expect(Object.fromEntries(new Headers(init?.headers))).toEqual({ 'user-agent': USER_AGENT });
    expect(init).toMatchObject({
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
  });

  it('[NFR-SEC-06] cover proxy rejects unsigned or malformed paths', async () => {
    const valid = await signedParams();
    const otherFileName = 'aaaaaaaa-b4a5-4968-8776-655443322110.jpg';
    const invalid = [
      { ...valid, sig: 'AAAAAAAAAAAAAAAAAAAAAA' },
      { ...valid, sig: `${valid.sig}x` },
      { ...valid, file: `${otherFileName}.256.jpg` },
      { ...valid, file: `${fileName}.128.jpg` },
      { ...valid, file: `${fileName}.256.png` },
      { ...valid, file: fileName },
      { ...valid, file: `${fileName.replace('.jpg', '.svg')}.256.jpg` },
      { ...valid, file: `${fileName.toUpperCase()}.256.jpg` },
      { ...valid, mangaId: 'not-a-uuid' },
      { ...valid, mangaId: '../../etc' },
    ];

    for (const params of invalid) {
      const response = await relay(params);
      expect(response.status, JSON.stringify(params)).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('[CAT-03] cover proxy turns MangaDex placeholder into an error', async () => {
    const params = await signedParams();
    const upstream = [
      // The placeholder served to hotlinkers: 200, but private and no-store (V-07 § 7).
      new Response(jpeg, {
        headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' },
      }),
      new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } }),
      new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
      new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } }),
      new Response(new Uint8Array(MAX_COVER_BYTES + 1), {
        headers: { 'content-type': 'image/jpeg' },
      }),
    ];

    for (const answer of upstream) {
      fetchMock.mockResolvedValueOnce(answer);
      const response = await relay(params);
      expect(response.status).toBe(502);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('cdn-cache-control')).toBeNull();
    }

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect((await relay(params)).status).toBe(502);
  });

  it('[D-45] serves the cover with the CDN and browser cache headers', async () => {
    const response = await relay(await signedParams());

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('cache-control')).toBe('public, max-age=2592000');
    expect(response.headers.get('cdn-cache-control')).toBe('public, max-age=31536000');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(jpeg);
  });
});
