"use client";

import { useEffect, useState } from "react";
import { ScoreRing } from "./score-ring";
import type { MediaKind } from "@/lib/types";

/**
 * % de recommandation d'un titre sur sa fiche.
 * Affiche tout de suite le score TMDB seul, puis le score complet
 * (Letterboxd / Series Graph) quand la réponse arrive, sans bloquer la page.
 */
export function TitleMatch({
  kind,
  tmdbId,
  initial,
}: {
  kind: MediaKind;
  tmdbId: number;
  initial: number;
}) {
  const [score, setScore] = useState(initial);

  useEffect(() => {
    let alive = true;
    setScore(initial);
    fetch(`/api/match?kind=${kind}&id=${tmdbId}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ score?: unknown }>) : null))
      .then((json) => {
        if (!alive || !json || typeof json.score !== "number" || !Number.isFinite(json.score)) return;
        setScore(Math.max(1, Math.min(99, Math.round(json.score))));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [kind, tmdbId, initial]);

  return (
    <div className="flex items-center gap-3">
      <ScoreRing score={score} size={52} />
      <div className="min-w-0">
        <p className="label text-accent">Recommandation pour toi</p>
        <p className="mt-1 text-sm text-fg">
          <span className="tabular-nums">{score} %</span> de correspondance avec tes goûts
        </p>
      </div>
    </div>
  );
}
