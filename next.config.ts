import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Baked into each image from the commit SHA so an open tab can detect a
  // rolling deploy and reload instead of calling stale Server Action IDs.
  deploymentId: process.env.NEXT_DEPLOYMENT_ID || undefined,
  devIndicators: false,
  experimental: {
    serverActions: {
      // Normalized Trello imports are posted to a server action. The default
      // 1 MB limit is too small for boards with long descriptions.
      bodySizeLimit: "4mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
