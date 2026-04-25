import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';

const nextConfig: NextConfig = {
  // Enable standalone output for containerized deployments
  // output: 'standalone',
};

export default withSentryConfig(nextConfig, {
  silent: true,
  // Source maps are uploaded automatically when SENTRY_AUTH_TOKEN is set
});
