'use client';

// TanStack Query for the API calls of the client (D-22). Private data never goes through it: it is
// read from Dexie. One client per browser tab, created on first render (never shared between the
// requests of the server render).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';

export function QueryProvider({ children }: { readonly children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
