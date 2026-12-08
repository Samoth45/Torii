'use client';
// Switch (specs 7.2), from shadcn/ui on Radix restyled with the tokens: `brand` when on,
// `border-strong` track when off. Role `switch`, toggled with Space; named by a <label> or
// `aria-label` (NFR-A11Y-03). 20 px high, with a 40 px hit area on mobile.
import { Switch as SwitchPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors touch-target',
        'data-[state=checked]:bg-brand data-[state=unchecked]:bg-border-strong',
        'disabled:cursor-not-allowed disabled:opacity-45',
        focusRing,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-full bg-text ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-on-brand data-[state=unchecked]:translate-x-0"
      />
    </SwitchPrimitive.Root>
  );
}
