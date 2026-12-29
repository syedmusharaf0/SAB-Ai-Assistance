/** @type {import('next').NextConfig} */
const nextConfig = {
  // NEXT_STATIC_EXPORT=1 builds a static export served by FastAPI in the
  // all-in-one Docker image.
  ...(process.env.NEXT_STATIC_EXPORT === "1" ? { output: "export" } : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};
export default nextConfig;
