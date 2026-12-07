// Every component ships with its stories (NFR-MAINT-06, specs 7.5).
import { describe, expect, it } from 'vitest';

import { componentFiles, missingStories, sourceFiles } from './missing-stories.ts';

describe('component stories', () => {
  it('[NFR-MAINT-06] a component without a stories file next to it is reported', () => {
    expect(
      missingStories([
        'src/button/Button.tsx',
        'src/button/Button.stories.tsx',
        'src/badge/StatusBadge.tsx',
        'src/badge/StatusBadge.test.tsx',
        'src/card/WorkCard.tsx',
        'src/stories/WorkCard.stories.tsx',
        'src/lib/utils.ts',
      ]),
    ).toEqual(['src/badge/StatusBadge.tsx', 'src/card/WorkCard.tsx']);
  });

  it('[NFR-MAINT-06] every component has stories', () => {
    const files = sourceFiles();

    expect(componentFiles(files).length).toBeGreaterThan(0);
    expect(missingStories(files)).toEqual([]);
  });
});
