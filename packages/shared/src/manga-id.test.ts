import { describe, expect, it } from 'vitest';

import { MANGA_WORK_ID_NAMESPACE, mangaWorkId } from './manga-id.js';

describe('mangaWorkId', () => {
  it('[D-09] a manga id is a stable UUID v5 of its MangaDex id', () => {
    const id = mangaWorkId('32d76d19-8a05-4db0-9fc2-e0b0648fe9d0');
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(mangaWorkId('32D76D19-8A05-4DB0-9FC2-E0B0648FE9D0')).toBe(id);
    expect(mangaWorkId('a9dd451c-3c45-4d66-a818-4e1b78855838')).not.toBe(id);
  });

  it('[D-09] the namespace never changes', () => {
    expect(MANGA_WORK_ID_NAMESPACE).toBe('41fda896-b25b-4e40-bc6d-4c6e216414a9');
    expect(mangaWorkId('32d76d19-8a05-4db0-9fc2-e0b0648fe9d0')).toBe(
      'b56b9e02-3584-5b0c-971e-159f55f3aa5a',
    );
  });
});
