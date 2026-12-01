import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Twilio SDK is server-only and large; keep it out of the bundler.
  serverExternalPackages: ["twilio"],
  // Build from this folder, even if a parent folder has its own lockfile.
  turbopack: { root: __dirname },
};

export default nextConfig;
