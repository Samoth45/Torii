// Components without stories (NFR-MAINT-06, specs 7.5): every `.tsx` file of packages/ui/src, other
// than stories and tests, has a `<Name>.stories.tsx` file next to it.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UI_ROOT = fileURLToPath(new URL('../../', import.meta.url));

const isComponent = (file: string): boolean =>
  file.endsWith('.tsx') && !file.endsWith('.stories.tsx') && !file.endsWith('.test.tsx');

/** Component files among the given paths. */
export const componentFiles = (files: readonly string[]): string[] => files.filter(isComponent);

/** Components whose stories file is missing, from a list of paths (`src/…`). */
export const missingStories = (files: readonly string[]): string[] => {
  const present = new Set(files);
  return componentFiles(files).filter(
    (file) => !present.has(file.replace(/\.tsx$/, '.stories.tsx')),
  );
};

/** Every file of packages/ui/src, as `src/…` paths. */
export const sourceFiles = (): string[] =>
  readdirSync(`${UI_ROOT}src`, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(UI_ROOT.length));
