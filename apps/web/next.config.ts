import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/trang-chu",
        permanent: true,
      },
      {
        source: "/advisor",
        destination: "/co-van",
        permanent: true,
      },
      {
        source: "/assessment",
        destination: "/danh-gia",
        permanent: true,
      },
      {
        source: "/assessment/:path*",
        destination: "/danh-gia/:path*",
        permanent: true,
      },
      {
        source: "/resources",
        destination: "/tai-lieu",
        permanent: true,
      },
      {
        source: "/resources/:path*",
        destination: "/tai-lieu/:path*",
        permanent: true,
      },
      {
        source: "/admin",
        destination: "/quan-tri",
        permanent: true,
      },
      {
        source: "/admin/questions",
        destination: "/quan-tri/cau-hoi",
        permanent: true,
      },
      {
        source: "/admin/tests",
        destination: "/quan-tri/de-thi",
        permanent: true,
      },
      {
        source: "/admin/cases",
        destination: "/quan-tri/ca-benh",
        permanent: true,
      },
      {
        source: "/admin/classes",
        destination: "/quan-tri/lop-hoc",
        permanent: true,
      },
      {
        source: "/admin/users",
        destination: "/quan-tri/nguoi-dung",
        permanent: true,
      },
      {
        source: "/admin/:path*",
        destination: "/quan-tri/:path*",
        permanent: true,
      },
      {
        source: "/osce",
        destination: "/chay-tram",
        permanent: true,
      },
      {
        source: "/osce/:path*",
        destination: "/chay-tram/:path*",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    const apiUrl = process.env.INTERNAL_API_URL || "http://localhost:8000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
