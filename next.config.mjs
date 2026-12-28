// GitHub Pages serves the site from /VideoGameJournal and cannot run a Next.js
// server, so STATIC_EXPORT=true switches to a static export with that basePath.
const isStaticExport = process.env.STATIC_EXPORT === "true";
const pagesBasePath = "/VideoGameJournal";

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [],
    ...(isStaticExport ? { unoptimized: true } : {}),
  },
  ...(isStaticExport
    ? {
        output: "export",
        basePath: pagesBasePath,
        trailingSlash: true,
        // next/image with `unoptimized` does not prepend basePath to src itself.
        env: { NEXT_PUBLIC_BASE_PATH: pagesBasePath },
      }
    : {
        // Custom headers are unsupported with `output: export`.
        async headers() {
          return [
            {
              // Apply to all pages in the app
              source: "/:path*",
              headers: [
                {
                  key: "Content-Security-Policy",
                  // Allow any site to embed this page in an <iframe>
                  value: "frame-ancestors *;",
                },
                // NOTE: X-Frame-Options is legacy and does not support a wildcard;
                // if your platform injects X-Frame-Options: SAMEORIGIN you may need
                // to remove/override it via platform settings.
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
