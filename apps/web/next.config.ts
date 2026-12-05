import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // No Next.js image optimization (ADR-018): native <img>, MangaDex covers through the relay route (D-45).
  images: { unoptimized: true },
};

export default nextConfig;
