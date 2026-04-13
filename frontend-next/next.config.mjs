/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Three.js packages need transpilation
  transpilePackages: ["three"],
};

export default nextConfig;
