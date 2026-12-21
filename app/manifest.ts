import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "La Régie — recommandations films & séries",
    short_name: "La Régie",
    description:
      "Importe tes films Letterboxd et tes séries TV Time ou Trakt, note des titres et choisis des genres : recommandations de films et séries disponibles en France.",
    start_url: "/",
    display: "standalone",
    lang: "fr",
    background_color: "#070B1A",
    theme_color: "#070B1A",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
