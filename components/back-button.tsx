"use client";

import { useRouter } from "next/navigation";

/** Bouton retour : revient à la page précédente (ou à `fallbackHref` si la fiche est ouverte directement). */
export function BackButton({ fallbackHref, label = "Retour" }: { fallbackHref: string; label?: string }) {
  const router = useRouter();

  function onClick() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 text-xs text-faint transition-colors duration-200 hover:text-accent"
    >
      <span aria-hidden="true">←</span> {label}
    </button>
  );
}
