/** @type {import('next').NextConfig} */
const isStaticExport = process.env.STATIC_EXPORT === "true";
const pagesBasePath = "/VideoGameJournal";

const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.steamstatic.com" },
      { protocol: "https", hostname: "steamcdn-a.akamaihd.net" },
    ],
    ...(isStaticExport ? { unoptimized: true } : {}),
  },

  ...(isStaticExport
    ? {
        // Режим для GitHub Pages
        output: "export",
        basePath: pagesBasePath,
        trailingSlash: true,
        // next/image с unoptimized сам не добавляет basePath
        env: { NEXT_PUBLIC_BASE_PATH: pagesBasePath },
      }
    : {
        // Обычный (серверный) режим — headers работают только здесь
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                {
                  key: "Content-Security-Policy",
                  value: "frame-ancestors *;",
                },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;