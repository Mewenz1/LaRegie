"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Bouton « Vu » : coche le prochain épisode depuis une carte, sans ouvrir la fiche. */
export function NextEpisodeButton({
  tmdbId,
  season,
  episode,
  className = "",
}: {
  tmdbId: number;
  season: number;
  episode: number;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function mark() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/episode-seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, season, episode, seen: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Épisode impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Épisode impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="block">
      <button
        type="button"
        disabled={busy}
        onClick={() => void mark()}
        aria-label={`Marquer l'épisode Saison ${season} Épisode ${episode} comme vu`}
        title={`Marquer S${season}E${episode} comme vu`}
        className={`chip min-h-11 w-full cursor-pointer justify-center px-3 py-1.5 text-[11px] font-semibold transition-colors duration-200 hover:border-accent/60 hover:bg-accent-soft hover:text-accent active:bg-accent-soft disabled:opacity-60 sm:min-h-0 ${className}`}
      >
        {busy ? "Enregistrement…" : "Épisode vu"}
      </button>
      {error && (
        <span className="mt-1 block text-[11px] text-accent-2" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
