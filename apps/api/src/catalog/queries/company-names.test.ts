import { describe, expect, it } from 'vitest';

import namesFile from '../data/company-names.json' with { type: 'json' };
import { COMPANY_NAMES, companyDisplayName } from './company-names.js';

const display = (name: string) => companyDisplayName(name, name);

describe('companyDisplayName', () => {
  it('[CAT-05] a listed name takes its reviewed spelling', () => {
    expect(display('mappa')).toBe('MAPPA');
    expect(display('ufotable')).toBe('ufotable');
    expect(display('studio 4°c')).toBe('Studio 4°C');
    expect(display('nhk')).toBe('NHK');
  });

  it('[CAT-05] another name gets capitals after a space, a hyphen and a dot', () => {
    expect(display('a-1 pictures')).toBe('A-1 Pictures');
    expect(display('j.c.staff')).toBe('J.C.Staff');
    expect(display('kyoto animation co., ltd.')).toBe('Kyoto Animation Co., Ltd.');
    expect(companyDisplayName('ōkami film', 'okami film')).toBe('Ōkami Film');
  });

  it('[CAT-05] no capital after an apostrophe', () => {
    expect(display("brain's base")).toBe("Brain's Base");
    expect(display('jinni’s animation studio')).toBe('Jinni’s Animation Studio');
  });

  it('[CAT-05] accent variants of one studio share one name', () => {
    expect(companyDisplayName('dōga kōbō', 'doga kobo')).toBe(display('doga kobo'));
  });

  it('[CAT-05] the list has no duplicate and changes only case, accents and apostrophes', () => {
    expect(COMPANY_NAMES.size).toBe(namesFile.names.length);
    const fold = (name: string) =>
      name.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
    for (const { key, name } of namesFile.names) expect(fold(name)).toBe(key);
  });
});
