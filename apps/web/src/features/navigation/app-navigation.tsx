'use client';
// Top bar and bottom tab bar wired to the app (UI-03, UI-04): translated labels, active entry from
// the current route, router links, and the search sent to `/discover?q=…`. The right side of the
// top bar comes from the layout (theme toggle; sync indicator and account menu with T-503).
import { BottomTabBar, mainNavKeys, SearchField, TopBar } from '@torii/ui';
import type { NavItem } from '@torii/ui';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { currentNavKey, navRoutes, searchHref } from './routes';

function useNavItems(): readonly NavItem[] {
  const t = useTranslations('nav');
  return mainNavKeys.map((key) => ({ key, href: navRoutes[key], label: t(key) }));
}

export function AppTopBar({ actions }: { readonly actions?: ReactNode }) {
  const t = useTranslations('nav');
  const tSearch = useTranslations('search');
  const router = useRouter();
  const items = useNavItems();
  return (
    <TopBar
      items={items}
      current={currentNavKey(usePathname())}
      homeHref={navRoutes.home}
      homeLabel={t('homeLink')}
      navLabel={t('label')}
      linkComponent={Link}
      search={
        <SearchField
          labels={{
            label: tSearch('label'),
            placeholder: tSearch('placeholder'),
            open: tSearch('open'),
            close: tSearch('close'),
          }}
          onSearch={(query) => {
            router.push(searchHref(query));
          }}
        />
      }
      actions={actions}
    />
  );
}

export function AppBottomTabBar() {
  const t = useTranslations('nav');
  return (
    <BottomTabBar
      items={useNavItems()}
      current={currentNavKey(usePathname())}
      label={t('label')}
      linkComponent={Link}
    />
  );
}
