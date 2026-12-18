'use client';
// Error state of the anime and manga pages (UI-11, specs 7.3): the API or the source is down, or the
// answer is malformed. Offline, the page was never visited (otherwise the browser cache serves
// it): OfflineState. Retry reloads the server data of the page.
import { Button, ErrorState, OfflineState } from '@torii/ui';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { startTransition, useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

export function WorkError({ reset }: { readonly reset: () => void }) {
  const t = useTranslations('states');
  const router = useRouter();
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const retry = (
    <Button
      onClick={() => {
        startTransition(() => {
          router.refresh();
          reset();
        });
      }}
    >
      {t('retry')}
    </Button>
  );
  return online ? (
    <ErrorState title={t('error.title')} description={t('error.description')} action={retry} />
  ) : (
    <OfflineState
      title={t('offline.title')}
      description={t('offline.description')}
      action={retry}
    />
  );
}
