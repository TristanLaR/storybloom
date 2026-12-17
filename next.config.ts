import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the dev badge from covering the wizard controls on narrow screens.
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.convex.cloud",
      },
    ],
  },
};

export default nextConfig;
