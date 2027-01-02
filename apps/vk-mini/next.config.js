/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  transpilePackages: ['@mirastros-universal/design-system', '@mirastros-universal/shared-core'],
}

module.exports = nextConfig
