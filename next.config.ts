import type { NextConfig } from 'next';

const nextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: {
    '/guide': ['./src/content/user-guide.md'],
  },
  experimental: {
    // Requests that pass through the login middleware are held in memory and
    // silently cut off at this size (10 MB by default), which turned large
    // uploads into a 422. Uploads now skip the middleware (src/middleware.ts);
    // this stays as headroom for other requests. The upload size limit is the
    // backend's MAX_UPLOAD_MB.
    middlewareClientMaxBodySize: '100mb',
  },
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
} satisfies NextConfig;

export default nextConfig;

