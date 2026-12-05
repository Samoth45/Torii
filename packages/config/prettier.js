// Shared Prettier config. LF everywhere, like .gitattributes (T-101).
/** @type {import('prettier').Config} */
const config = {
  endOfLine: 'lf',
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
};

export default config;
