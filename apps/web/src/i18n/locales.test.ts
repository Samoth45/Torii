import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { getRewrittenUrl } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { createTranslator } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '../proxy';
import { intlConfig } from './config';
import { defaultLocale, negotiateLocale, resolveLocale } from './locales';

const appDir = fileURLToPath(new URL('../app', import.meta.url));

/** Every folder under src/app, relative to it. */
const routeFolders = (dir: string, prefix = ''): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const path = `${prefix}/${entry.name}`;
      return [path, ...routeFolders(`${dir}/${entry.name}`, path)];
    });

describe('interface language', () => {
  it('[LANG-01] interface switches between French and English', async () => {
    const french = await intlConfig(resolveLocale({ cookie: 'fr', acceptLanguage: 'en-US' }));
    const english = await intlConfig(resolveLocale({ cookie: 'en', acceptLanguage: 'fr-FR' }));

    expect(french.locale).toBe('fr');
    expect(english.locale).toBe('en');
    const t = (config: typeof french) =>
      createTranslator({ locale: config.locale, messages: config.messages });
    expect(t(french)('errors.WORK_NOT_FOUND')).toBe('Œuvre introuvable.');
    expect(t(english)('errors.WORK_NOT_FOUND')).toBe('Title not found.');
  });

  it('[LANG-01] initial language is deduced from the browser', () => {
    expect(negotiateLocale('fr-FR,fr;q=0.9,en-US;q=0.8')).toBe('fr');
    expect(negotiateLocale('en-GB,en;q=0.9,fr;q=0.8')).toBe('en');
    expect(negotiateLocale('de-DE,de;q=0.9,fr;q=0.5')).toBe('fr');
    expect(negotiateLocale('en;q=0.2, FR-ca;q=0.7')).toBe('fr');
    expect(negotiateLocale('fr;q=0, de')).toBe(defaultLocale);
    expect(negotiateLocale('ja')).toBe('en');
    expect(negotiateLocale(null)).toBe('en');
    expect(negotiateLocale('*')).toBe('en');
  });

  it('[LANG-01] a cookie without a supported language falls back to the browser language', () => {
    expect(resolveLocale({ cookie: 'de', acceptLanguage: 'fr' })).toBe('fr');
    expect(resolveLocale({ cookie: undefined, acceptLanguage: 'fr' })).toBe('fr');
  });
});

describe('locale-free URLs', () => {
  beforeEach(() => {
    vi.stubEnv('APP_ENV', 'dev');
    vi.stubEnv('API_ORIGIN', 'http://localhost:4000');
    vi.stubEnv('PROXY_SECRET', 'secret-proxy-0123456789abcdef0123456789');
    vi.stubEnv('IMAGE_PROXY_SECRET', 'secret-image-0123456789abcdef0123456789');
    vi.stubEnv('MANGADEX_USER_AGENT', 'Torii-dev/0.1 (contact)');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('[NFR-I18N-03] URLs do not depend on the locale', () => {
    // No route segment carries the language: the same URL serves both languages.
    const segments = routeFolders(appDir).flatMap((path) => path.split('/').filter(Boolean));
    expect(segments.filter((segment) => /^(fr|en|\[+\.*(locale|lang)\]+)$/i.test(segment))).toEqual(
      [],
    );
    // The language comes from the cookie or the browser, never from the path.
    expect(resolveLocale({ cookie: 'en', acceptLanguage: 'fr' })).toBe('en');
    // No redirection to a prefixed URL: proxy.ts lets pages render at their own path.
    const response = proxy(new NextRequest('https://torii.example/anime/12345'));
    expect(response.headers.get('location')).toBeNull();
    expect(getRewrittenUrl(response)).toBeNull();
  });
});
