// TmdbSource behind `SOURCE_TMDB=disabled` (SRC-04): nothing is called, everything is absent, so the
// page renders without TMDB synopsis, banner and platforms ("disponibilité inconnue", DISPO-01 CA3).
import { ok } from '@torii/shared';

import type { TmdbSource } from '../../application/ports/tmdb-source.js';

export const disabledTmdbSource = (): TmdbSource => ({
  enabled: false,
  title: () => Promise.resolve(ok(null)),
  season: () => Promise.resolve(ok(null)),
  providers: () => Promise.resolve(ok(null)),
  search: () => Promise.resolve(ok([])),
});
