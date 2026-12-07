// Files of the token pipeline (specs 7.4).
import { fileURLToPath } from 'node:url';

const fromUi = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url));

export const TOKEN_PATHS = {
  /** Design system export, reference copy in the repo (D-32). */
  designTokens: fromUi('../../design/tokens.json'),
  /** Exact copy read by the generator. */
  tokens: fromUi('tokens/tokens.json'),
  /** Generated, never edited by hand. */
  tokensCss: fromUi('src/styles/tokens.css'),
  /** Tailwind entry point of the design system (also read by the ESLint class rules). */
  globalsCss: fromUi('src/styles/globals.css'),
} as const;
