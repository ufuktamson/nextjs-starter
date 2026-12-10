import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { securityHeaders } from './src/core/security/headers';

const withNextIntl = createNextIntlPlugin('./src/app/i18n-request.ts');

const config: NextConfig = {
  // Self-hosting: a minimal server bundle for the Docker image (docs/architecture.md).
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

export default withNextIntl(config);
