// Root layout, skeleton (T-107). Language, theme, fonts and providers come with T-111 and M2 (specs 7.1).
import type { ReactNode } from 'react';

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
