---
paths:
  - "apps/api/src/common/observability/**"
  - "apps/api/src/common/rate-limit/**"
  - "apps/api/src/recommendations/**"
  - "apps/api/src/imports/**"
  - "apps/api/src/accounts/**"
  - "apps/web/src/**/sentry*"
  - "apps/web/src/proxy.ts"
  - "apps/web/src/app/img/**"
---

- Store only provider id and display name for users; never the Discord token or e-mail.
- Guest recommendation bodies: no logging, no cache, no Sentry, no database (RECO-02).
  Import resolve bodies: no logging, no Sentry.
- Sentry (D-43, specs 7.6): configured through `dataCollection`; no IP, cookies, headers, bodies or
  full URLs (route templates only); no browser tracing, session, replay or feedback; no tunnel;
  nothing in browser storage.
- Rate-limit keys use hashed IPs (HMAC with `RATE_LIMIT_SALT`) or user ids, with short TTLs.
  The IP comes from `x-client-ip`, set by the proxy and trusted only with a valid `x-proxy-secret`.
- The MangaDex cover relay route (D-45) sends only `MANGADEX_USER_AGENT`: never the visitor's IP,
  `Referer`, cookies or `Via`.
- Any new personal data or processor must be added to `docs/processing-register.md` (T-902) and
  the privacy page in the same PR.
