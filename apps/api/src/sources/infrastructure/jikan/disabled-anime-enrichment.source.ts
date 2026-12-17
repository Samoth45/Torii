// AnimeEnrichmentSource behind `SOURCE_JIKAN=disabled` (SRC-04, ADR-029): nothing is called, every
// part is absent, so the page renders with the default title alone and without characters or
// staff (LANG-02 CA3, CAT-07 CA1). The port answers parts, not one Result: `disabledSource` does
// not fit it.
import { ok } from '@torii/shared';

import type { AnimeEnrichmentSource } from '../../application/ports/anime-enrichment-source.js';

export const disabledAnimeEnrichmentSource = (): AnimeEnrichmentSource => ({
  enabled: false,
  enrichment: () => Promise.resolve({ anime: ok(null), characters: ok(null), staff: ok(null) }),
});
