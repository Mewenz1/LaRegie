"use client";

import { useRef, useState } from "react";
import { TitleRating } from "./title-rating";

/**
 * Fiche d'une série : les étoiles restent à leur place. Pour une série pas
 * encore vue, la note est enregistrée normalement (la série entre dans « Vus »
 * avec la note), puis on demande « Vus en entier ? ». Sans réponse, la série
 * reste dans « Vus » (Oui par défaut). « Non » l'ajoute à « En cours de
 * visionnage » et invite à noter les saisons vues dans la section Saisons.
 */
export function SeriesDetailRating({
  tmdbId,
  initialRating,
  initialWatchedAt = null,
  initialRewatchCount = 0,
  seen = true,
}: {
  tmdbId: number;
  initialRating: number | null;
  initialWatchedAt?: string | null;
  initialRewatchCount?: number;
  seen?: boolean;
}) {
  const initiallySeen = useRef(seen).current;
  const [ask, setAsk] = useState(false);
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleRated() {
    if (initiallySeen) return;
    setAsk(true);
    setAdded(false);
    setError(null);
  }

  function answerWhole() {
    setAsk(false);
  }

  async function answerPartial() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/watching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Ajout impossible à enregistrer.");
      setAsk(false);
      setAdded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ajout impossible à enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <TitleRating
        kind="tv"
        tmdbId={tmdbId}
        initialRating={initialRating}
        initialWatchedAt={initialWatchedAt}
        initialRewatchCount={initialRewatchCount}
        seen={seen}
        onRated={handleRated}
      />
      {ask && (
        <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-card border border-line bg-inset px-3 py-2">
          <span className="text-xs font-semibold text-fg">Vus en entier ?</span>
          <button
            type="button"
            disabled={busy}
            onClick={answerWhole}
            className="chip px-3 py-1 text-[11px] font-semibold transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
          >
            Oui
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void answerPartial()}
            className="chip px-3 py-1 text-[11px] font-semibold transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
          >
            Non
          </button>
        </div>
      )}
      {added && (
        <p className="w-full text-[11px] leading-relaxed text-muted">
          Série ajoutée à « En cours de visionnage ». Note les saisons que tu as vues ci-dessous.
        </p>
      )}
      {error && (
        <p className="w-full text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
