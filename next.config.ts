import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { securityHeaders } from './src/core/security/headers';

const withNextIntl = createNextIntlPlugin('./src/app/i18n-request.ts');

// This folder is the app's root even inside another repository with its own lockfile, such as the
// full-stack starter's apps/web; otherwise the standalone server moves into a subfolder.
const root = import.meta.dirname;

const config: NextConfig = {
  // Self-hosting: a minimal server bundle for the Docker image (docs/architecture.md).
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  // The starter owns its engineering instructions.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

export default withNextIntl(config);
