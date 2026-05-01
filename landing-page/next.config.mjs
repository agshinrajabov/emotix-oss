/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'export',
  images: {
    formats: ['image/webp'],
    unoptimized: true,
  },
};

export default nextConfig;
