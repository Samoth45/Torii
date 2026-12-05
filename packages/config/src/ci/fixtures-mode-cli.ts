// `pnpm ci:fixtures-mode`: first step of the CI checks (T-109). Exits 1 unless SOURCES_MODE=fixtures.
import { checkFixturesMode } from './fixtures-mode.ts';

const result = checkFixturesMode(process.env);
if (result.ok) {
  console.log('SOURCES_MODE=fixtures: real sources are not called');
} else {
  console.error(result.message);
  process.exitCode = 1;
}
