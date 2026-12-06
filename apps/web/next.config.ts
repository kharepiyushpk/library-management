import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // Docker builds set NEXT_OUTPUT=standalone: a self-contained server in .next/standalone.
  // The monorepo root is the tracing root so packages/shared is included.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.join(import.meta.dirname, '../../') }
    : {}),
};

export default nextConfig;
