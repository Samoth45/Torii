'use client';
// Content that needs the network (UI-11 CA2): without it, OfflineState and a retry take its place,
// and it comes back with the network.
import { Button, OfflineState } from '@torii/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useOnline } from './use-online';

export function OfflineGate({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('states');
  const router = useRouter();
  const online = useOnline();
  if (online) return children;
  return (
    <OfflineState
      title={t('offline.title')}
      description={t('offline.description')}
      action={
        <Button
          onClick={() => {
            router.refresh();
          }}
        >
          {t('retry')}
        </Button>
      }
    />
  );
}
