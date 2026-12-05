---
paths:
  - "apps/api/src/sources/**"
  - "apps/api/src/imports/**"
---

- Every source call goes through its port, the shared outbound token (Redis) and the cache
  (fresh / stale-servable durations from ADR-015). Never call a source from the browser.
  Images: dataset CDNs and TMDB load directly in `<img>`; MangaDex covers only through the signed
  relay route `/img/md/…` of `apps/web` (D-45), built by the API for accepted works only.
- MangaDex: `contentRating[]` always explicit (`safe`, `suggestive`, + `erotica` only with PREF-02);
  reject any response whose `attributes.contentRating` is `pornographic` (treated as not found),
  and `erotica` without PREF-02 (D-40). No chapter or MangaDex@Home endpoints; send `MANGADEX_USER_AGENT`.
- Jikan means the Jikan v4 contract, served by the Tenrai API instance at `JIKAN_BASE_URL`
  (ADR-029); ignore unknown fields. Wikidata is used only for the anime → TMDB mapping, in
  `apps/jobs` (D-33, D-41).
- On 429 (and 403 for MangaDex) pause the source with a Redis key for `Retry-After` (specs 4.4).
- Each adapter has a `fixtures` and a `disabled` variant; a disabled or failing source returns
  "absent", never an error that breaks a page.
- Keep the attribution data (source, license) with every response used for display.
