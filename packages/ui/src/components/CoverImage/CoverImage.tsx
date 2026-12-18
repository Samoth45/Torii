'use client';
// Cover of a work (CAT-03 CA2, specs 7.6, design/components/WorkCard): 2:3 ratio, `radius-md`,
// `border`. Native <img> (ADR-018), lazy unless `priority`, no referrer. Missing image, default picture of the
// dataset, or load failure (blocked by the CSP, 404…): neutral `surface-2` fallback with the Lucide
// `image` icon. Never a broken image. Decorative: the title next to it names the work.
import { ImageIcon } from 'lucide-react';
import { useState } from 'react';
import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils.js';
import { coverSource } from './cover-image.js';

export type CoverImageProps = Omit<ComponentProps<'div'>, 'children'> & {
  /** Cover URL from the source CDN or the MangaDex relay (`/img/md/…`). */
  readonly src: string | null | undefined;
  /** `thumbnail`: 32 px wide rows (WorkRow), smaller icon and radius. */
  readonly size?: 'default' | 'thumbnail';
  /** Above the fold (work page header): loaded at once with a high priority, for the LCP. */
  readonly priority?: boolean;
};

export function CoverImage({
  src,
  size = 'default',
  priority = false,
  className,
  ...props
}: CoverImageProps) {
  const url = coverSource(src);
  // The URL that failed to load: a new `src` gets its own attempt, without an effect.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const fallback = url === null || failedUrl === url;

  return (
    <div
      data-slot="cover-image"
      data-fallback={fallback ? '' : undefined}
      className={cn(
        'relative aspect-(--cover-ratio) shrink-0 overflow-hidden border border-border bg-surface-2',
        size === 'thumbnail' ? 'w-8 rounded-sm' : 'w-full rounded-md',
        className,
      )}
      {...props}
    >
      {fallback ? (
        <span aria-hidden className="absolute inset-0 grid place-items-center text-text-subtle">
          <ImageIcon className={size === 'thumbnail' ? 'size-3' : 'size-8'} strokeWidth={1.5} />
        </span>
      ) : (
        <img
          src={url}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover"
          onError={() => {
            setFailedUrl(url);
          }}
        />
      )}
    </div>
  );
}
