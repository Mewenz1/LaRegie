import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dossier de build séparé possible pour un second serveur local (REGIE_DIST_DIR).
  distDir: process.env.REGIE_DIST_DIR || ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "a.ltrbxd.com" },
      { protocol: "https", hostname: "image.tmdb.org" },
      { protocol: "https", hostname: "cdn.myanimelist.net" },
    ],
  },
};

export default nextConfig;
