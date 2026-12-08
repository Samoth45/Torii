import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // packages/ui est consommé en source TypeScript (comme prévu pour le monorepo).
  transpilePackages: ['@v10/ui'],
  // La vérification de types de `next build` doit rester active : c'est ce qu'on teste.
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
