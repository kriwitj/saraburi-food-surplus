import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  output: process.env.NEXT_OUTPUT_STANDALONE === '1' ? 'standalone' : undefined,
  serverExternalPackages: ['exceljs'],
  allowedDevOrigins: [process.env.APP_ORIGIN, ...(process.env.APP_ALLOWED_ORIGINS ?? '').split(',')]
    .filter((origin): origin is string => Boolean(origin?.trim()))
    .map(origin => new URL(origin.trim()).hostname),
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
