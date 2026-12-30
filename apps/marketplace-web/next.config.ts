import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ['@dukaamo/ui', '@dukaamo/shared', '@dukaamo/design-tokens', '@dukaamo/api-client', '@dukaamo/types'],
};

export default nextConfig;
