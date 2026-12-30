"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MediaKind } from "@/lib/types";

/** Bouton « coup de cœur » (comme les likes Letterboxd) sur un titre vu. */
export function FavoriteButton({
  kind,
  tmdbId,
  initialFavorite,
  seen = true,
  compact = false,
  className = "",
}: {
  kind: MediaKind;
  tmdbId: number;
  initialFavorite: boolean;
  seen?: boolean;
  /** Variante petite icône seule (cartes de la liste des vus). */
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [favorite, setFavorite] = useState(initialFavorite);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFavorite(initialFavorite);
  }, [initialFavorite]);

  async function toggle() {
    if (busy) return;
    const next = !favorite;
    setBusy(true);
    setError(null);
    setFavorite(next);
    try {
      const res = await fetch("/api/entry-favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId, favorite: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; favorite?: boolean };
      if (!res.ok) throw new Error(json.error || "Coup de cœur impossible à enregistrer.");
      if (typeof json.favorite === "boolean") setFavorite(json.favorite);
      router.refresh();
    } catch (err) {
      setFavorite(!next);
      setError(err instanceof Error ? err.message : "Coup de cœur impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  if (!seen) return null;
  const thisOne = kind === "film" ? "ce film" : "cette série";
  const heart = (
    <svg
      viewBox="0 0 24 24"
      className={compact ? "h-[18px] w-[18px]" : "h-3.5 w-3.5"}
      fill={favorite ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.3 7.9 3.6 4.5 7.2 4.5c2 0 3.6 1 4.8 2.7 1.2-1.7 2.8-2.7 4.8-2.7 3.6 0 5.9 3.4 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2Z" />
    </svg>
  );

  if (compact) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        aria-pressed={favorite}
        aria-label={
          favorite ? `Retirer ${thisOne} de tes coups de cœur` : `Ajouter ${thisOne} à tes coups de cœur`
        }
        title={favorite ? "Retirer le coup de cœur" : "Ajouter aux coups de cœur"}
        className={`grid h-11 w-11 cursor-pointer place-items-center disabled:opacity-60 sm:h-8 sm:w-8 ${className}`}
      >
        <span
          className={`grid h-8 w-8 place-items-center rounded-full border transition-colors duration-200 ${
            favorite
              ? "border-accent/60 bg-accent-soft text-accent"
              : "border-white/15 bg-night/70 text-fg backdrop-blur hover:text-accent"
          }`}
        >
          {heart}
        </span>
      </button>
    );
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        aria-pressed={favorite}
        title={favorite ? "Retirer le coup de cœur" : `Ajouter ${thisOne} aux coups de cœur`}
        className={`chip inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] transition-colors duration-200 hover:border-accent/60 disabled:opacity-60 ${
          favorite ? "border-accent/60 bg-accent-soft text-accent" : "text-muted hover:text-accent"
        } ${className}`}
      >
        {heart}
        Coup de cœur
      </button>
      {error && (
        <span className="text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
