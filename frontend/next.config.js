/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  images: {
    domains: ['localhost'],
  },
  webpack: (config) => {
    // Handle canvas for PixiJS
    config.externals = config.externals || {};
    config.externals.canvas = 'commonjs canvas';
    return config;
  },
};

module.exports = nextConfig;

