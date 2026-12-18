import type { NextConfig } from "next";

const apiTarget = process.env.NEXT_PUBLIC_API_ORIGIN || "http://127.0.0.1:5150";

const nextConfig: NextConfig = {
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

export default nextConfig;
