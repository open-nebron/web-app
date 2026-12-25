import createBundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = createBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
  openAnalyzer: false,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 's3.nebron.live',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '9000',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '9000',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '3000',
        pathname: '/**',
      },
    ],
  },
  async rewrites() {
    const authUrl = process.env.INTERNAL_AUTH_URL || 'http://auth:4001';
    const coreUrl = process.env.INTERNAL_CORE_URL || 'http://core:4002';
    const chatUrl = process.env.INTERNAL_CHAT_URL || 'http://chat:4003';
    const voiceUrl = process.env.INTERNAL_VOICE_URL || 'http://voice:4004';
    const spacesUrl = process.env.INTERNAL_SPACES_URL || 'http://spaces:4005';
    const recUrl = process.env.INTERNAL_REC_URL || 'http://recommendation:4006';
    const notifyUrl = process.env.INTERNAL_NOTIFY_URL || 'http://notifications:4008';
    const botUrl = process.env.INTERNAL_BOT_URL || 'http://bot-gateway:4009';
    const s3Url = process.env.INTERNAL_S3_URL || 'http://minio:9000';
    return [
      { source: '/api/auth/:path*', destination: `${authUrl}/auth/:path*` },
      { source: '/api/auth-cookie/:path*', destination: `${authUrl}/auth/:path*` },
      { source: '/api/core/:path*', destination: `${coreUrl}/:path*` },
      { source: '/api/chat/:path*', destination: `${chatUrl}/:path*` },
      { source: '/api/voice/:path*', destination: `${voiceUrl}/:path*` },
      { source: '/api/spaces/:path*', destination: `${spacesUrl}/:path*` },
      { source: '/api/recommendation/:path*', destination: `${recUrl}/:path*` },
      { source: '/api/notifications/:path*', destination: `${notifyUrl}/:path*` },
      { source: '/api/bots/:path*', destination: `${botUrl}/:path*` },
      { source: '/nebron-media/:path*', destination: `${s3Url}/nebron-media/:path*` },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);
