"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** Change la couleur de fond du site selon l'espace : films ou séries. */
export function SpaceTheme() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const type = params.get("type");

  useEffect(() => {
    let space: "film" | "tv" | null = null;
    if (pathname.startsWith("/series")) {
      space = "tv";
    } else if (pathname.startsWith("/films")) {
      space = "film";
    } else if (pathname.startsWith("/en-cours") || pathname.startsWith("/a-l-arret") || pathname.startsWith("/prochainement")) {
      space = "tv";
    } else if (pathname.startsWith("/watchlist/series")) {
      space = "tv";
    } else if (pathname.startsWith("/watchlist")) {
      space = "film";
    } else if (
      pathname.startsWith("/vus") ||
      pathname.startsWith("/stats") ||
      pathname.startsWith("/agenda") ||
      pathname.startsWith("/notes") ||
      pathname.startsWith("/exclues") ||
      pathname.startsWith("/sans-compte") ||
      pathname.startsWith("/profil") ||
      pathname.startsWith("/personnes")
    ) {
      space = type === "tv" || type === "series" ? "tv" : "film";
    }
    if (space) {
      document.documentElement.dataset.space = space;
      // Mémorise le dernier espace utilisé : à la connexion, l'accueil ouvre ses recommandations.
      if (!document.cookie.split("; ").includes(`regie_espace=${space}`)) {
        document.cookie = `regie_espace=${space}; path=/; max-age=31536000; samesite=lax`;
      }
    } else {
      delete document.documentElement.dataset.space;
    }
  }, [pathname, type]);

  return null;
}
