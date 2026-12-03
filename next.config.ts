import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["better-sqlite3", "ffmpeg-static"],
  experimental: { serverActions: { bodySizeLimit: "250mb" }, proxyClientMaxBodySize: "250mb" },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
