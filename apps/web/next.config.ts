import type { NextConfig } from "next";

const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : "standalone",
  images: { unoptimized: true },
  ...(!isStaticExport
    ? {
        async rewrites() {
          const backendUrl = process.env.BACKEND_URL || "http://localhost:8083";
          return [
            { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
          ];
        },
      }
    : {}),
};

export default nextConfig;
