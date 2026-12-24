"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Poster } from "./poster";
import { ScoreRing } from "./score-ring";
import type { MediaKind } from "@/lib/types";

export type WatchlistItem = {
  id: string;
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  createdAt: string;
  score: number | null;
  voteAverage: number | null;
};

type WatchlistSort = "date" | "score" | "note" | "annee";

const SORTS: { key: WatchlistSort; label: string }[] = [
  { key: "date", label: "Date d'ajout" },
  { key: "score", label: "Recommandation" },
  { key: "note", label: "Note TMDB" },
  { key: "annee", label: "Année" },
];

const time = (value: string) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Grille de la watchlist : tri, % de recommandation et retrait de la watchlist. */
export function WatchlistBoard({ kind, items }: { kind: MediaKind; items: WatchlistItem[] }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [rows, setRows] = useState(items);
  useEffect(() => {
    setRows(items);
  }, [items]);
  const [sort, setSort] = useState<WatchlistSort>("date");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const copy = [...rows];
    switch (sort) {
      case "score":
        return copy.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || time(b.createdAt) - time(a.createdAt));
      case "note":
        return copy.sort((a, b) => (b.voteAverage ?? -1) - (a.voteAverage ?? -1) || time(b.createdAt) - time(a.createdAt));
      case "annee":
        return copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || time(b.createdAt) - time(a.createdAt));
      default:
        return copy.sort((a, b) => time(b.createdAt) - time(a.createdAt));
    }
  }, [rows, sort]);

  async function remove(item: WatchlistItem) {
    setBusyId(item.tmdbId);
    setError(null);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", kind, tmdbId: item.tmdbId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Retrait impossible.");
      setRows((prev) => prev.filter((r) => r.tmdbId !== item.tmdbId));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retrait impossible.");
    } finally {
      setBusyId(null);
    }
  }

  if (rows.length === 0) {
    return (
      <div className="card-surface p-6">
        <p className="text-sm text-muted">
          {isFilm ? "Aucun film" : "Aucune série"} dans ta watchlist pour l&apos;instant. Ajoute un titre depuis une fiche ou une
          recommandation avec « Ajouter à ma watchlist ».
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] text-muted">Trier par :</p>
        <nav className="flex flex-nowrap gap-1 sm:flex-wrap sm:gap-1.5" aria-label="Trier la watchlist">
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSort(s.key)}
              aria-pressed={sort === s.key}
              className={`whitespace-nowrap px-1.5 py-1.5 text-[10px] transition-colors duration-200 sm:px-3 sm:text-[11px] ${
                sort === s.key ? "chip chip-active" : "chip"
              }`}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {sorted.map((item) => (
          <li key={item.id}>
            <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
              <Link
                href={`${base}/${item.tmdbId}`}
                className="block flex-1"
                aria-label={`Voir la fiche de ${item.title}`}
              >
                <span className="relative block aspect-[2/3] overflow-hidden bg-raised">
                  <Poster
                    title={item.title}
                    poster={item.poster}
                    kindLabel={isFilm ? "Film" : "Série"}
                    year={item.year}
                    tmdbId={item.tmdbId}
                    kind={kind}
                  />
                  {item.score != null && (
                    <span className="absolute left-2 top-2">
                      <ScoreRing score={item.score} />
                    </span>
                  )}
                </span>
                <span className="block px-3 pb-2 pt-3">
                  <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                    {item.title}
                  </span>
                  <span className="label mt-1.5 block text-faint">
                    {[item.year, isFilm ? "Film" : "Série"].filter(Boolean).join(" · ") || "—"}
                  </span>
                  <span className="mt-1 block text-[11px] leading-tight text-faint">
                    {[
                      item.score != null ? `${item.score} % de correspondance` : null,
                      item.voteAverage != null && item.voteAverage > 0
                        ? `Note TMDB ${item.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </span>
                </span>
              </Link>
              <div className="p-3 pt-0">
                <button
                  type="button"
                  disabled={busyId === item.tmdbId}
                  onClick={() => void remove(item)}
                  aria-label={`Retirer ${item.title} de ma watchlist`}
                  className="w-full rounded-full border border-line px-3 py-1.5 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
                >
                  {busyId === item.tmdbId ? "Retrait…" : "Retirer de ma watchlist"}
                </button>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
