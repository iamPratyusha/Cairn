/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["unpdf"],
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
