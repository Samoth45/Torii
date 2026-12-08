import type { ReactNode } from 'react';

export const metadata = { title: 'V-10' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
