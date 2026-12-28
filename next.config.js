/** @type {import('next').NextConfig} */
const isMobile = process.env.BUILD_TARGET === 'mobile';

const nextConfig = {
  reactStrictMode: true,
  // The iOS / Android apps bundle a static copy of the site (see capacitor.config.ts)
  // Lesson videos are kept by the browser for a week, so replays don't download again
  ...(!isMobile && {
    async headers() {
      return [{ source: '/lesson-videos/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] }];
    },
  }),
  ...(isMobile && { output: 'export', images: { unoptimized: true } }),
};

module.exports = nextConfig;
