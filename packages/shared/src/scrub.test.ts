import { describe, expect, it } from 'vitest';

import { redactIdSegments, scrubText, scrubUrl, SCRUBBED_TEXT_MAX_LENGTH } from './scrub.js';

describe('scrub', () => {
  it('[NFR-RGPD-08] identifiers in a path become [id]', () => {
    expect(redactIdSegments('/works/12345')).toBe('/works/[id]');
    expect(redactIdSegments('/manga/0f6e1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b/covers')).toBe(
      '/manga/[id]/covers',
    );
    expect(redactIdSegments('/api/sync/pull')).toBe('/api/sync/pull');
  });

  it('[NFR-RGPD-08] a URL keeps its origin and path template, never its query or fragment', () => {
    expect(scrubUrl('HTTPS://API.mangadex.org')).toBe('https://api.mangadex.org');
    expect(scrubUrl('https://api.mangadex.org/manga?title=berserk&email=a@b.fr#x')).toBe(
      'https://api.mangadex.org/manga',
    );
    expect(scrubUrl('/works/42?token=secret')).toBe('/works/[id]');
  });

  it('[NFR-RGPD-08] e-mails, IP addresses and URLs are masked in a free text', () => {
    expect(scrubText('GET /api/users/42/lists?email=jane@example.com')).toBe(
      'GET /api/users/[id]/lists',
    );
    const text = scrubText(
      'Failed for jane.doe@example.com from 203.0.113.7 and 2001:db8::1:2:3 on https://torii.app/works/42?q=x',
    );
    expect(text).toBe('Failed for [email] from [ip] and [ip] on https://torii.app/works/[id]');
    expect(text).not.toMatch(/jane|203\.0|2001:db8|q=x/);
  });

  it('[NFR-RGPD-08] every IPv6 form is masked', () => {
    expect(scrubText('a ::1 b fe80:0:0:0:0:0:0:1 c 2001:db8:: d')).toBe('a [ip] b [ip] c [ip] d');
  });

  it('[NFR-RGPD-08] a scrubbed text is capped', () => {
    expect(scrubText('x'.repeat(2000))).toHaveLength(SCRUBBED_TEXT_MAX_LENGTH);
  });
});
