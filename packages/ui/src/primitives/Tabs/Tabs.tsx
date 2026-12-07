'use client';
// Tabs (specs 7.2), from shadcn/ui on Radix restyled with the tokens: `surface-2` list, the active
// tab on `surface-1`. Radix gives the roles (`tablist`, `tab`, `tabpanel`) and the arrow keys.
import { Tabs as TabsPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { focusRing } from '../../lib/focus.js';
import { cn } from '../../lib/utils.js';

export function Tabs({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    />
  );
}

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'inline-flex h-10 w-fit items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'relative inline-flex h-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent px-3 text-body-strong whitespace-nowrap text-text-muted transition-colors touch-target hover:text-text',
        'disabled:pointer-events-none disabled:opacity-45',
        'data-[state=active]:border-border data-[state=active]:bg-surface-1 data-[state=active]:text-text',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
        focusRing,
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 rounded-md', focusRing, className)}
      {...props}
    />
  );
}
