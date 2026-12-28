import type { MetadataRoute } from "next";

export const dynamic = "force-static";  

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Игровой дневник",
    short_name: "Дневник",
    description:
      "Личный дневник игровых сессий: оценки по критериям, плюсы и минусы, подробный разбор впечатлений.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#020817",
    icons: [
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
