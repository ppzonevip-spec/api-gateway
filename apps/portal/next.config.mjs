/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@api-gateway/shared'],
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${process.env.PORTAL_API_URL || 'http://localhost:4000'}/api/v1/:path*`,
      },
    ]
  },
}

export default nextConfig
