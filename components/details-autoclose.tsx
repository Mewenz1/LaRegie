"use client";

import { useEffect } from "react";

/**
 * Ferme les menus déroulants (`details[data-menu]`) ouverts quand on clique ailleurs
 * dans la page, ou avec la touche Échap.
 */
export function DetailsAutoClose() {
  useEffect(() => {
    function closeAll(except?: Element | null) {
      document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((el) => {
        if (except && el.contains(except)) return;
        el.removeAttribute("open");
      });
    }
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Element | null;
      if (!target) return;
      // Un clic sur le résumé d'un menu laisse le navigateur ouvrir ou fermer ce menu,
      // mais ferme les autres menus déjà ouverts.
      const summary = target.closest("details[data-menu] > summary");
      if (summary) {
        closeAll(summary);
        return;
      }
      closeAll(target);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeAll();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
