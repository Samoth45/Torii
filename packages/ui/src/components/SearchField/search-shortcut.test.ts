import { describe, expect, it } from 'vitest';

import { isTypingTarget, shouldFocusSearch } from './search-shortcut.js';
import type { ShortcutEvent } from './search-shortcut.js';

/** A focused element as the keydown event sees it (duck-typed: unit tests run in Node). */
const element = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, ...extra });

const slash = (target: unknown, extra: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
  key: '/',
  target: target as EventTarget,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  isComposing: false,
  defaultPrevented: false,
  ...extra,
});

describe('search shortcut', () => {
  it('[UI-04] slash focuses search except while typing', () => {
    // Outside any field: the slash goes to the search.
    expect(shouldFocusSearch(slash(element('BODY')))).toBe(true);
    expect(shouldFocusSearch(slash(element('A')))).toBe(true);
    expect(shouldFocusSearch(slash(element('BUTTON')))).toBe(true);
    expect(shouldFocusSearch(slash(element('INPUT', { type: 'checkbox' })))).toBe(true);
    expect(shouldFocusSearch(slash(null))).toBe(true);

    // While typing: the character is typed normally (CA1).
    expect(shouldFocusSearch(slash(element('INPUT', { type: 'text' })))).toBe(false);
    expect(shouldFocusSearch(slash(element('INPUT', { type: 'search' })))).toBe(false);
    expect(shouldFocusSearch(slash(element('INPUT', { type: 'number' })))).toBe(false);
    expect(shouldFocusSearch(slash(element('TEXTAREA')))).toBe(false);
    expect(shouldFocusSearch(slash(element('SELECT')))).toBe(false);
    expect(shouldFocusSearch(slash(element('DIV', { isContentEditable: true })))).toBe(false);
    expect(shouldFocusSearch(slash(element('DIV', { role: 'combobox' })))).toBe(false);
    expect(shouldFocusSearch(slash(element('BODY'), { isComposing: true }))).toBe(false);
  });

  it('[UI-04] only the bare slash key is a shortcut', () => {
    expect(shouldFocusSearch(slash(element('BODY'), { key: 'k' }))).toBe(false);
    expect(shouldFocusSearch(slash(element('BODY'), { ctrlKey: true }))).toBe(false);
    expect(shouldFocusSearch(slash(element('BODY'), { metaKey: true }))).toBe(false);
    expect(shouldFocusSearch(slash(element('BODY'), { altKey: true }))).toBe(false);
    expect(shouldFocusSearch(slash(element('BODY'), { defaultPrevented: true }))).toBe(false);
  });

  it('[UI-04] typing targets are text fields and editable content', () => {
    expect(isTypingTarget(element('INPUT'))).toBe(true);
    expect(isTypingTarget(element('INPUT', { type: 'email' }))).toBe(true);
    expect(isTypingTarget(element('INPUT', { type: 'radio' }))).toBe(false);
    expect(isTypingTarget(element('INPUT', { type: 'range' }))).toBe(false);
    expect(isTypingTarget(element('P'))).toBe(false);
    expect(isTypingTarget(undefined)).toBe(false);
  });
});
