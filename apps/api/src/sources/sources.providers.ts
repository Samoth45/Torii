// Wiring of the sources module (ADR-027): ports bound to their adapters with useFactory, no
// decorator on adapters nor use cases. SOURCES_MODE=fixtures swaps the transport only: the same
// MangaDex and Jikan adapters read recorded responses (NFR-MAINT-02).
import type { Provider } from '@nestjs/common';

import { SOURCE_CACHE } from '../common/cache/source-cache.js';
import type { SourceCache } from '../common/cache/source-cache.js';
import { APP_CONFIG } from '../common/config/config.module.js';
import type { AppConfig } from '../common/config/env.js';
import { ErrorReporter } from '../common/observability/error-reporter.js';
import { OUTBOUND_TOKENS } from '../common/rate-limit/outbound-tokens.js';
import type { OutboundTokens } from '../common/rate-limit/outbound-tokens.js';
import { SOURCE_PAUSE } from '../common/rate-limit/source-pause.js';
import type { SourcePause } from '../common/rate-limit/source-pause.js';
import { ANIME_ENRICHMENT_SOURCE } from './application/ports/anime-enrichment-source.js';
import type { AnimeEnrichmentSource } from './application/ports/anime-enrichment-source.js';
import { MANGA_SOURCE } from './application/ports/manga-source.js';
import type { MangaSource } from './application/ports/manga-source.js';
import { MANGA_LOOKUP, MangaLookup } from './application/queries/manga-lookup.query.js';
import { fixtureHttpGet } from './infrastructure/http/fixture-http-get.js';
import { liveHttpGet } from './infrastructure/http/http-get.js';
import { disabledAnimeEnrichmentSource } from './infrastructure/jikan/disabled-anime-enrichment.source.js';
import {
  JikanAnimeEnrichmentSource,
  TENRAI_BASE_URL,
} from './infrastructure/jikan/jikan.source.js';
import { MangaDexMangaSource } from './infrastructure/mangadex/mangadex.source.js';

/** CI has no MANGADEX_USER_AGENT: it never calls MangaDex (fixtures). */
const FIXTURES_USER_AGENT = 'Torii-fixtures/0.1';

export const sourcesProviders: Provider[] = [
  {
    provide: MANGA_SOURCE,
    useFactory: (
      config: AppConfig,
      tokens: OutboundTokens,
      pause: SourcePause,
      cache: SourceCache,
      reporter: ErrorReporter,
    ): MangaSource =>
      new MangaDexMangaSource({
        http: config.SOURCES_MODE === 'fixtures' ? fixtureHttpGet('mangadex') : liveHttpGet,
        tokens,
        pause,
        cache,
        reporter,
        userAgent: config.MANGADEX_USER_AGENT ?? FIXTURES_USER_AGENT,
      }),
    inject: [APP_CONFIG, OUTBOUND_TOKENS, SOURCE_PAUSE, SOURCE_CACHE, ErrorReporter],
  },
  {
    // SOURCE_JIKAN=disabled: no call, null blocks (SRC-04). Fixtures are Tenrai recordings, matched
    // on their host: the fixtures transport reads them at the Tenrai address.
    provide: ANIME_ENRICHMENT_SOURCE,
    useFactory: (
      config: AppConfig,
      tokens: OutboundTokens,
      pause: SourcePause,
      cache: SourceCache,
      reporter: ErrorReporter,
    ): AnimeEnrichmentSource => {
      if (config.SOURCE_JIKAN === 'disabled') return disabledAnimeEnrichmentSource();
      const fixtures = config.SOURCES_MODE === 'fixtures';
      return new JikanAnimeEnrichmentSource({
        http: fixtures ? fixtureHttpGet('jikan') : liveHttpGet,
        tokens,
        pause,
        cache,
        reporter,
        baseUrl: fixtures ? TENRAI_BASE_URL : (config.JIKAN_BASE_URL ?? TENRAI_BASE_URL),
      });
    },
    inject: [APP_CONFIG, OUTBOUND_TOKENS, SOURCE_PAUSE, SOURCE_CACHE, ErrorReporter],
  },
  {
    provide: MANGA_LOOKUP,
    useFactory: (source: MangaSource, config: AppConfig) =>
      new MangaLookup(source, config.IMAGE_PROXY_SECRET),
    inject: [MANGA_SOURCE, APP_CONFIG],
  },
];
