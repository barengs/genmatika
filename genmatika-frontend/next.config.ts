import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const apiTarget = process.env.NEXT_PUBLIC_API_ORIGIN || "http://127.0.0.1:5150";

export default function nextConfig(phase: string): NextConfig {
  const distDir =
    process.env.NEXT_DIST_DIR ||
    (phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next");

  return {
    distDir,
    images: {
      unoptimized: true,
    },
    async rewrites() {
      return [
        {
          source: "/api/v1/:path*",
          destination: `${apiTarget}/api/v1/:path*`,
        },
        {
          source: "/swagger-ui/:path*",
          destination: `${apiTarget}/swagger-ui/:path*`,
        },
      ];
    },
  };
}
