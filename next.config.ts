import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/islamic-quiz",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
