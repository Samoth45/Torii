// Theme switch (PREF-04, UI-01): a quiet icon button that goes from the current theme to the other.
// Presentational: the current theme and the translated labels come in, the choice goes out through
// `onThemeChange`. Storing it (cookie, preferences) is the caller's job (specs 7.1, D-14).
import { Moon, Sun } from 'lucide-react';

import { cn } from '../../lib/utils.js';

export const themes = ['dark', 'light'] as const;
export type Theme = (typeof themes)[number];

export type ThemeToggleProps = {
  readonly theme: Theme;
  readonly onThemeChange: (theme: Theme) => void;
  /** Translated accessible names of the action: switch to the light or to the dark theme. */
  readonly labels: { readonly toLight: string; readonly toDark: string };
  readonly className?: string;
};

export function ThemeToggle({ theme, onThemeChange, labels, className }: ThemeToggleProps) {
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? labels.toLight : labels.toDark;
  const Icon = next === 'light' ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        onThemeChange(next);
      }}
      className={cn(
        // 16 px icon + 12 px padding: a 40 px touch target.
        'inline-flex items-center justify-center rounded-md p-3 text-text-muted',
        'hover:bg-surface-2 hover:text-text',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
        className,
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={2} />
    </button>
  );
}
