import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@qr-platform/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
