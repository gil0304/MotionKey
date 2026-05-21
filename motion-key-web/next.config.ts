import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    // Handle "/" -> "/login" at the framework level so we don't need a page
    // that calls redirect() (which can hit a clientReferenceManifest bug
    // in Next.js 15.x after hot-reloads).
    return [{ source: "/", destination: "/login", permanent: false }];
  },
};

export default nextConfig;
