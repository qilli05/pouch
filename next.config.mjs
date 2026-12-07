/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets Next.js tree-shake the motion library's imports instead of
  // bundling the whole package into every client chunk that touches it.
  experimental: {
    optimizePackageImports: ["motion"],
  },
};
export default nextConfig;