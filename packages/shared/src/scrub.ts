// Personal data scrubbing for error reports (NFR-RGPD-08, specs 7.6, D-43, D-48). Shared by the
// Sentry configuration of the front and of the API, and by the `server_errors` journal.
// Pure functions, no Sentry type: each app maps its events onto them.

const ID_SEGMENT = /\/(?:\d+|[0-9a-f-]{16,}|[A-Za-z0-9_-]{24,})(?=\/|$)/gi;
const URL_IN_TEXT = /\b(?:https?:\/\/[^\s'"()<>]+|\/[A-Za-z0-9_\-./[\]]*\?[^\s'"()<>]*)/g;
const EMAIL = /[^\s@'"<>()]+@[^\s@'"<>()]+\.[A-Za-z]{2,}/g;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
/** Full form (8 groups) or compressed form (`::`) with at least one group. */
const IPV6 =
  /(?:\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|(?:\b[0-9a-f]{1,4}:)+:(?:[0-9a-f]{1,4}\b:?)*|::[0-9a-f]{1,4}\b(?::[0-9a-f]{1,4}\b)*)/gi;

/** Longest scrubbed text kept in a report or a `server_errors` row. */
export const SCRUBBED_TEXT_MAX_LENGTH = 500;

/** Replaces each path segment that looks like an identifier (digits, uuid, long token) by `[id]`. */
export const redactIdSegments = (path: string): string => path.replace(ID_SEGMENT, '/[id]');

/**
 * Keeps the origin (absolute URL) and the path of a URL, with identifiers replaced by `[id]`.
 * Query string and fragment are dropped: they may carry search terms, tokens or e-mails.
 */
export const scrubUrl = (raw: string): string => {
  // No `URL` here: packages/shared has no DOM nor Node types.
  const withoutQuery = raw.replace(/[?#].*$/s, '');
  const origin = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(withoutQuery)?.[0] ?? '';
  const path = withoutQuery.slice(origin.length);
  return `${origin.toLowerCase()}${redactIdSegments(path)}`;
};

/** Masks URLs (scrubbed), e-mail addresses and IP addresses in a free text, and caps its length. */
export const scrubText = (text: string): string =>
  text
    .replace(URL_IN_TEXT, (match) => scrubUrl(match))
    .replace(EMAIL, '[email]')
    .replace(IPV4, '[ip]')
    .replace(IPV6, '[ip]')
    .slice(0, SCRUBBED_TEXT_MAX_LENGTH);
