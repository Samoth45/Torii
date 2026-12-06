// Named formats for dates, numbers and durations (NFR-I18N-02): components use
// `format.dateTime(date, 'long')` or `format.number(value, 'decimal')`, never a hand-built string.
import type { Formats } from 'next-intl';

export const formats = {
  dateTime: {
    short: { day: 'numeric', month: 'short', year: 'numeric' },
    long: { day: 'numeric', month: 'long', year: 'numeric' },
  },
  number: {
    integer: { maximumFractionDigits: 0 },
    decimal: { maximumFractionDigits: 1 },
  },
} as const satisfies Formats;
