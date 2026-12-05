// Shared Prettier config. LF everywhere, like .gitattributes (T-101).
/** @type {import('prettier').Config} */
const config = {
  endOfLine: 'lf',
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
  // Markdown: keep double quotes in front matter (`paths` globs of .claude/rules, specs claude-md).
  overrides: [{ files: '*.md', options: { singleQuote: false } }],
};

export default config;
