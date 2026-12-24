"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { spaceSwitchTarget, type SpaceKey } from "./space-switcher";

/** Pages où le glissement horizontal change d'espace (films ↔ séries). */
function canSwipe(pathname: string): boolean {
  if (pathname.startsWith("/films") || pathname.startsWith("/series") || pathname.startsWith("/watchlist")) return true;
  if (pathname.startsWith("/personnes")) return true;
  return ["/vus", "/agenda", "/notes", "/sans-compte", "/exclues", "/profil"].includes(pathname);
}

function currentSpace(pathname: string, search: string): SpaceKey {
  if (pathname.startsWith("/watchlist")) return pathname.startsWith("/watchlist/series") ? "tv" : "film";
  if (pathname.startsWith("/series")) return "tv";
  if (pathname.startsWith("/films")) return "film";
  const type = new URLSearchParams(search).get("type");
  return type === "tv" || type === "series" ? "tv" : "film";
}

function targetHref(space: SpaceKey, pathname: string): string {
  if (pathname.startsWith("/watchlist")) return space === "tv" ? "/watchlist/series" : "/watchlist";
  return spaceSwitchTarget(space, pathname);
}

/**
 * Glissement du doigt sur l'écran : vers la droite → espace séries, vers la gauche → espace films.
 * Un mouvement surtout vertical (défilement de la page) est ignoré.
 */
export function SpaceSwipe() {
  const pathname = usePathname() ?? "";
  const router = useRouter();

  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let tracking = false;

    function onStart(e: TouchEvent) {
      if (e.touches.length !== 1) {
        tracking = false;
        return;
      }
      const target = e.target as Element | null;
      if (target?.closest?.("input, textarea, select, [data-no-swipe]")) {
        tracking = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }

    function onEnd(e: TouchEvent) {
      if (!tracking) return;
      tracking = false;
      const touch = e.changedTouches[0];
      if (!touch || !canSwipe(pathname)) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      const next: SpaceKey = dx > 0 ? "tv" : "film";
      if (currentSpace(pathname, window.location.search) === next) return;
      router.push(targetHref(next, pathname));
    }

    function onCancel() {
      tracking = false;
    }

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [pathname, router]);

  return null;
}
