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
        aria-label={`Épisode vu : saison ${season}, épisode ${episode}`}
        title={`Épisode vu : S${season}E${episode}`}
        className={`chip min-h-11 w-full cursor-pointer justify-center gap-1.5 border-accent/45 bg-panel px-3 py-1.5 text-[11px] font-semibold text-accent transition-colors duration-200 hover:border-accent hover:bg-accent-soft hover:text-accent active:scale-[0.98] disabled:opacity-60 sm:min-h-0 ${className}`}
      >
        {!busy && (
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 8.6l3.2 3.2L13 4.8" />
          </svg>
        )}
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
