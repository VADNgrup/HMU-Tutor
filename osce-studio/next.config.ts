import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Toàn bộ nội dung chạy offline trong lab: không gọi dịch vụ ngoài.
  images: {
    // Ảnh trong /public, không qua CDN tối ưu của Vercel.
    unoptimized: true,
  },
};

export default nextConfig;
