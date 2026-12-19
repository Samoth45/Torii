// Tags of a work page (CAT-06, specs 4.3, T-313): one badge per tag group, with the group label of
// the interface language, linked to the search on the group key and the work's media type. A tag
// the list does not have (list unavailable, adult tag without the preference) keeps its raw name and
// links on itself. Exclude-only groups (loli, shota) never show.
import type { InterfaceLocale, TagGroup } from '@torii/shared';

import { discoverHref, parseDiscoverParams } from '../discover/discover-params';

export type TagBadge = { readonly key: string; readonly label: string; readonly href: string };

/** The label of the interface language, the group key when the group has none yet. */
export const tagLabel = (group: TagGroup, locale: InterfaceLocale): string =>
  (locale === 'fr' ? group.labelFr : group.labelEn) ?? group.key;

/** The search on one tag group, for the work's media type. */
export const tagHref = (key: string, mediaType: 'anime' | 'manga'): string =>
  discoverHref({ ...parseDiscoverParams({}), type: mediaType, genres: [key] });

export const tagBadges = (
  tags: readonly string[],
  groups: readonly TagGroup[] | null,
  mediaType: 'anime' | 'manga',
  locale: InterfaceLocale,
): TagBadge[] => {
  const groupOf = new Map<string, TagGroup>();
  for (const group of groups ?? []) for (const tag of group.tags) groupOf.set(tag, group);
  const badges = new Map<string, TagBadge>();
  for (const tag of tags) {
    const group = groupOf.get(tag);
    if (group?.excludeOnly === true) continue;
    const key = group?.key ?? tag;
    if (badges.has(key)) continue;
    badges.set(key, {
      key,
      label: group === undefined ? tag : tagLabel(group, locale),
      href: tagHref(key, mediaType),
    });
  }
  return [...badges.values()];
};
