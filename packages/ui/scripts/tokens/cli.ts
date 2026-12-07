// `pnpm tokens`: regenerates src/styles/tokens.css from tokens/tokens.json (specs 7.4).
// Fails without writing anything when a token collides with a shadcn variable (D-27).
import { readFileSync, writeFileSync } from 'node:fs';

import type { DesignTokens } from './design-tokens.ts';
import { generateTokensCss } from './generate.ts';
import { TOKEN_PATHS } from './paths.ts';

const tokens = JSON.parse(readFileSync(TOKEN_PATHS.tokens, 'utf8')) as DesignTokens;
const result = generateTokensCss(tokens);

if (result.ok) {
  writeFileSync(TOKEN_PATHS.tokensCss, result.css);
  console.log(`tokens.css generated: ${TOKEN_PATHS.tokensCss}`);
} else {
  console.error(
    `Tokens named like a shadcn variable they are not mapped to (D-27): ${result.names.join(', ')}.` +
      ' Rename them in the design system, or map them in scripts/tokens/shadcn.ts (specs 7.4).',
  );
  process.exitCode = 1;
}
