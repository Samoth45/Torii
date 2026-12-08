import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { AnimeListsXmlSource, parseAnimeLists } from './anime-lists-source.js';

// Synthetic file (identifiers 90000x, D-41): never an extract of anime-list-master.xml.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<anime-list>
  <anime anidbid="900001" tvdbid="1" defaulttvdbseason="1" tmdbtv="1001" tmdbseason="2" tmdboffset="">
    <name>Synthetic One</name>
    <mapping-list><mapping anidbseason="1" tvdbseason="1">;1-2;</mapping-list>
  </anime>
  <anime anidbid="900002" tvdbid="movie" tmdbid="2002,2003" imdbid="tt0">
    <name>Synthetic Two</name>
  </anime>
  <anime anidbid='900003' tmdbtv='3003' tmdbseason='a' tmdboffset='12'/>
  <anime anidbid="900004" tvdbid="4"><name>No TMDB</name></anime>
</anime-list>
`;

const fetchOf = (body: string, status = 200) =>
  ((_input: string | URL | Request, init?: RequestInit) => {
    expect(new Headers(init?.headers).get('user-agent')).toBe('ua');
    return Promise.resolve(new Response(body, { status }));
  }) as typeof fetch;

describe('Anime-Lists source', () => {
  it('[D-41] reads the 5 attributes of each anime, nothing else', () => {
    expect(parseAnimeLists(XML)).toEqual([
      { anidbId: '900001', tmdbTv: 1001, tmdbSeason: '2', tmdbOffset: '', tmdbMovies: [] },
      { anidbId: '900002', tmdbTv: null, tmdbSeason: '', tmdbOffset: '', tmdbMovies: [2002, 2003] },
      { anidbId: '900003', tmdbTv: 3003, tmdbSeason: 'a', tmdbOffset: '12', tmdbMovies: [] },
      { anidbId: '900004', tmdbTv: null, tmdbSeason: '', tmdbOffset: '', tmdbMovies: [] },
    ]);
  });

  it('[D-41] the file SHA-256 is kept for mapping_ref, a cut file is not read in full', async () => {
    const read = await new AnimeListsXmlSource({ fetch: fetchOf(XML), userAgent: 'ua' }).read();
    expect(read.ok && read.value.sha256).toBe(createHash('sha256').update(XML).digest('hex'));
    expect(read.ok && read.value.entries).toHaveLength(4);

    const cut = await new AnimeListsXmlSource({
      fetch: fetchOf(XML.slice(0, 200)),
      userAgent: 'ua',
    }).read();
    expect(cut).toEqual({ ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' });
    const missing = await new AnimeListsXmlSource({
      fetch: fetchOf('', 404),
      userAgent: 'ua',
    }).read();
    expect(missing).toEqual({ ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' });
  });
});
