'use client';
// Header of a work page (UI-09, design system « Fiche »): a backdrop strip with the TMDB banner when
// there is one, otherwise the cover blurred, under the `overlay` veil. The TMDB file is shown as is
// (V-09 § 3.2): cropped by `object-cover`, never filtered. The cover overlaps the strip, the titles
// sit beside it on the page background (readable in both themes). A banner that fails to load falls
// back to the blurred cover, a missing cover to the plain strip. The backdrop is decorative.
// The cover has `priority`: it is the largest image above the fold (NFR-PERF-02).
import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../../lib/utils.js';
import { CoverImage } from '../CoverImage/CoverImage.js';
import { coverSource } from '../CoverImage/cover-image.js';
import { resolveWorkTitle } from '../WorkTitle/work-title.js';
import type { Locale, WorkTitles } from '../WorkTitle/work-title.js';

export type WorkHeaderBackground = 'banner' | 'cover' | 'none';

export type WorkHeaderProps = Omit<ComponentProps<'div'>, 'children'> & {
  readonly titles: WorkTitles;
  readonly locale: Locale;
  readonly coverUrl: string | null | undefined;
  /** TMDB backdrop (`image.tmdb.org`), from the enrichment. */
  readonly bannerUrl?: string | null | undefined;
  /** Facts under the titles (format, year, episodes…), already formatted. */
  readonly meta?: ReactNode;
  /** A notice above the facts, e.g. « Retirée du catalogue ». */
  readonly notice?: ReactNode;
  /** Actions (add to list…). */
  readonly actions?: ReactNode;
};

export function WorkHeader({
  titles,
  locale,
  coverUrl,
  bannerUrl,
  meta,
  notice,
  actions,
  className,
  ...props
}: WorkHeaderProps) {
  const { main, secondary } = resolveWorkTitle(titles, locale);
  const cover = coverSource(coverUrl);
  // The URLs that failed to load: a new URL gets its own attempt, without an effect.
  const [failedBanner, setFailedBanner] = useState<string | null>(null);
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const banner = bannerUrl !== null && bannerUrl !== undefined && bannerUrl !== failedBanner;
  const background: WorkHeaderBackground = banner
    ? 'banner'
    : cover !== null && cover !== failedCover
      ? 'cover'
      : 'none';

  return (
    <div data-slot="work-header" className={cn('flex flex-col', className)} {...props}>
      <div
        data-slot="work-header-backdrop"
        data-background={background}
        aria-hidden
        className="relative mx-bleed h-32 overflow-hidden bg-surface-2 md:h-56"
      >
        {background === 'banner' ? (
          <img
            src={bannerUrl ?? undefined}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover"
            onError={() => {
              setFailedBanner(bannerUrl ?? null);
            }}
          />
        ) : null}
        {background === 'cover' ? (
          <img
            src={cover ?? undefined}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full scale-110 object-cover blur-2xl"
            onError={() => {
              setFailedCover(cover);
            }}
          />
        ) : null}
        <div className="absolute inset-0 bg-overlay" />
      </div>
      {/* `items-start`: a column of facts taller than the cover never stretches it (2:3 ratio). */}
      <div className="relative flex items-start gap-4 md:gap-6">
        <CoverImage
          src={coverUrl}
          priority
          className="-mt-16 w-28 shadow-popover md:-mt-28 md:w-48"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2 pt-3 md:pt-4">
          <h1 className="text-h2 break-words text-text md:text-h1">{main}</h1>
          {secondary === null ? null : (
            <p data-slot="work-header-default-title" className="text-small text-text-muted">
              {secondary}
            </p>
          )}
          {notice}
          {meta}
          {actions === undefined ? null : (
            <div className="flex flex-wrap gap-2 pt-1">{actions}</div>
          )}
        </div>
      </div>
    </div>
  );
}
