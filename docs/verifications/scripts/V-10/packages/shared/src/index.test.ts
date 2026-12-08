import { describe, expect, it } from 'vitest';
import { formatProgress, parseListEntry } from './index.js';

describe('parseListEntry', () => {
  it('accepts a valid entry', () => {
    const result = parseListEntry({ workId: '0b3c1f9e-2a4d-4c8e-9f1a-6d2b7e8c9a10', status: 'current', progress: 3 });
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown status', () => {
    const result = parseListEntry({ workId: '0b3c1f9e-2a4d-4c8e-9f1a-6d2b7e8c9a10', status: 'watching', progress: 3 });
    expect(result.ok).toBe(false);
  });
});

describe('formatProgress', () => {
  it('shows the total when known', () => {
    expect(formatProgress({ workId: 'x', status: 'current', progress: 3 }, 12)).toBe('3/12');
  });
});
