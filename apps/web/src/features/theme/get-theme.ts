// Theme of the current request, for server components (the root layout and the toggle).
import { cookies } from 'next/headers';

import { resolveTheme, THEME_COOKIE } from './themes';
import type { Theme } from './themes';

export const getTheme = async (): Promise<Theme> =>
  resolveTheme((await cookies()).get(THEME_COOKIE)?.value);
