// next-intl configuration of a request, once its language is known (D-13).
import type { Messages } from 'next-intl';

import { formats } from './formats';
import type { Locale } from './locales';
import { loadMessages } from './messages';

export const intlConfig = async (
  locale: Locale,
): Promise<{ locale: Locale; messages: Messages; formats: typeof formats }> => ({
  locale,
  messages: await loadMessages(locale),
  formats,
});
