import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Compile workspace packages from TypeScript source — saves a build step
  // during dev. Published consumers consume the prebuilt dist/ instead.
  transpilePackages: ["@motion-key/core", "@motion-key/server", "@motion-key/react"],
  async redirects() {
    // Handle "/" -> "/login" at the framework level so we don't need a page
    // that calls redirect() (which can hit a clientReferenceManifest bug
    // in Next.js 15.x after hot-reloads).
    return [{ source: "/", destination: "/login", permanent: false }];
  },
};

export default nextConfig;
