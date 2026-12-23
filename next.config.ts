import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  agentRules: false,
  devIndicators: false,
  experimental: {
    agentUpgrade: false,
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
