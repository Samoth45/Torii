// Grid of covers (UI-05, design system « Toute la largeur »): `repeat(auto-fill, minmax(cover-min,
// 1fr))`, so columns are added as the width grows, up to `content-max`. Gap `space-3` on mobile,
// `space-4` from md. Each child becomes a list item.
import { Children } from 'react';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';

export type WorkGridProps = ComponentProps<'ul'>;

export function WorkGrid({ children, className, ...props }: WorkGridProps) {
  return (
    <ul
      data-slot="work-grid"
      // `list-style: none` removes the list role in Safari: keep it explicit.
      role="list"
      className={cn('grid w-full max-w-(--content-max) grid-cols-covers gap-3 md:gap-4', className)}
      {...props}
    >
      {Children.map(children, (child) => (
        <li className="min-w-0">{child}</li>
      ))}
    </ul>
  );
}
