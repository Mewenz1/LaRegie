"use client";

import { useEffect, useState } from "react";
import { ScoreBreakdownPanel } from "./score-breakdown";
import { ScoreRing } from "./score-ring";
import type { ScoreBreakdown } from "@/lib/recommend";
import type { MediaKind } from "@/lib/types";

/**
 * % de recommandation d'un titre sur sa fiche.
 * Le score initial vient du cache du profil s'il existe ; sinon le client
 * demande /api/match (même calcul canonique) et affiche le détail du calcul.
 */
export function TitleMatch({
  kind,
  tmdbId,
  initial,
}: {
  kind: MediaKind;
  tmdbId: number;
  initial: number | null;
}) {
  const [score, setScore] = useState<number | null>(initial);
  const [breakdown, setBreakdown] = useState<ScoreBreakdown | null>(null);

  useEffect(() => {
    let alive = true;
    setScore(initial);
    setBreakdown(null);
    fetch(`/api/match?kind=${kind}&id=${tmdbId}`)
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ score?: unknown; breakdown?: unknown }>)
          : null,
      )
      .then((json) => {
        if (!alive || !json) return;
        if (json.breakdown && typeof json.breakdown === "object") {
          const candidate = json.breakdown as ScoreBreakdown;
          if (Array.isArray(candidate.parts)) setBreakdown(candidate);
        }
        if (typeof json.score === "number" && Number.isFinite(json.score)) {
          setScore(Math.max(1, Math.min(99, Math.round(json.score))));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [kind, tmdbId, initial]);

  return (
    <div>
      <div className="flex items-center gap-3">
        {score != null ? (
          <ScoreRing score={score} size={52} />
        ) : (
          <span
            aria-hidden="true"
            className="h-[52px] w-[52px] shrink-0 animate-pulse rounded-full border border-line bg-raised"
          />
        )}
        <div className="min-w-0">
          <p className="label text-accent">Recommandation pour toi</p>
          {score != null ? (
            <p className="mt-1 text-sm text-fg">
              <span className="tabular-nums">{score} %</span> de correspondance avec tes goûts
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted" role="status">
              Calcul du pourcentage…
            </p>
          )}
        </div>
      </div>
      <ScoreBreakdownPanel breakdown={breakdown} />
    </div>
  );
}
