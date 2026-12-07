import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Excel dosyası (~12 MB) ve fiyat dosyaları yüklenebilsin
  experimental: {
    proxyClientMaxBodySize: "50mb",
    serverActions: { bodySizeLimit: "50mb" },
  },
  serverExternalPackages: ["exceljs"],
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
