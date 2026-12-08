'use client';
// Toasts (specs 7.2), Sonner as in shadcn/ui, restyled with the tokens: `surface-3`, `border`,
// `radius-lg`. Theme and labels come from the caller (no next-themes, no text in the package): the
// region name read by screen readers and the name of the close button. Sonner's own CSS is not in a
// cascade layer, so colors go through its CSS variables and inline styles; the focus ring and the
// hit area are outline and pseudo-element utilities, which it does not set.
import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from 'lucide-react';
import { Toaster as Sonner } from 'sonner';
import type { ToasterProps as SonnerProps } from 'sonner';
import type { CSSProperties } from 'react';

import type { Theme } from '../../components/ThemeToggle/ThemeToggle.js';
import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export { toast } from 'sonner';

export type ToasterProps = Omit<SonnerProps, 'theme' | 'containerAriaLabel' | 'icons' | 'style'> & {
  readonly theme: Theme;
  /** Translated names: the notification region and the close button of each toast. */
  readonly labels: { readonly region: string; readonly close: string };
};

const toasterStyle = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius-lg)',
} as CSSProperties;

export function Toaster({ theme, labels, toastOptions, ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      containerAriaLabel={labels.region}
      style={toasterStyle}
      icons={{
        success: <CircleCheck aria-hidden className="size-4 text-status-completed" />,
        info: <Info aria-hidden className="size-4 text-text-muted" />,
        warning: <TriangleAlert aria-hidden className="size-4 text-status-paused" />,
        error: <OctagonX aria-hidden className="size-4 text-danger" />,
        loading: <Loader2 aria-hidden className="size-4 animate-spin text-text-muted" />,
      }}
      toastOptions={{
        ...toastOptions,
        closeButtonAriaLabel: labels.close,
        actionButtonStyle: { background: 'var(--brand)', color: 'var(--on-brand)' },
        cancelButtonStyle: { background: 'var(--surface-2)', color: 'var(--text)' },
        classNames: {
          ...toastOptions?.classNames,
          toast: cn('font-sans shadow-popover', toastOptions?.classNames?.toast),
          title: cn('text-body-strong', toastOptions?.classNames?.title),
          description: cn('text-small text-text-muted', toastOptions?.classNames?.description),
          actionButton: cn('relative touch-target', focusRing),
          cancelButton: cn('relative touch-target', focusRing),
          closeButton: cn('touch-target', focusRing),
        },
      }}
      {...props}
    />
  );
}
