/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_DATA_VERSION:
      (process.env.VERCEL_DEPLOYMENT_ID || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(-10) ||
      String(Math.floor(Date.now() / 1000)),
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  outputFileTracingIncludes: {
    "/api/stories": [
      "./data/stories-index.json.gz",
      "./data/episode-shards/*.json.gz",
    ],
  },
  async headers() {
    return [
      {
        source: "/data/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
