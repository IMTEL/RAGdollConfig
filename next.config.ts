import type { NextConfig } from 'next';

const nextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: {
    '/guide': ['./src/content/user-guide.md'],
  },
  experimental: {
    // Requests to /api/* pass through the login middleware, which cuts bodies off
    // at 10 MB by default and breaks larger uploads (the backend then sees a
    // truncated form and answers 422). Match nginx's client_max_body_size; the
    // backend enforces its own MAX_UPLOAD_MB (default 50) with a clear 413.
    middlewareClientMaxBodySize: '100mb',
  },
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
} satisfies NextConfig;

export default nextConfig;

