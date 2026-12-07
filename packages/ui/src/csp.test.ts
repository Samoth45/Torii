import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import { TOASTER_STYLE_HASHES } from './csp.js';

/** The stylesheet Sonner inserts when it loads: the string given to `__insertCSS` in its ES build. */
const sonnerStylesheet = (): string => {
  const entry = createRequire(import.meta.url).resolve('sonner');
  const source = readFileSync(entry.replace(/index\.js$/, 'index.mjs'), 'utf8');
  const literal = /__insertCSS\(("(?:[^"\\]|\\.)*")\)/.exec(source)?.[1];
  if (literal === undefined) throw new Error('Sonner no longer calls __insertCSS with a string');
  return JSON.parse(literal) as string;
};

describe('Content-Security-Policy of the toasts', () => {
  it('[D-49] the allowed style hashes are the empty stylesheet and the installed Sonner one', () => {
    const hash = (css: string) =>
      `'sha256-${createHash('sha256').update(css, 'utf8').digest('base64')}'`;
    expect(TOASTER_STYLE_HASHES).toEqual([hash(''), hash(sonnerStylesheet())]);
  });
});
