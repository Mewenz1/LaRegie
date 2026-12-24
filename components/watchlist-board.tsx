"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatRuntime } from "@/lib/film-analysis";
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
  runtime: number | null;
};

type WatchlistSort = "date" | "score" | "note" | "annee" | "duree";
type SortDir = "asc" | "desc";

const SORTS: { key: WatchlistSort; label: string }[] = [
  { key: "date", label: "Date d'ajout" },
  { key: "score", label: "Recommandation" },
  { key: "note", label: "Note TMDB" },
  { key: "annee", label: "Année" },
  { key: "duree", label: "Durée" },
];

const DIRS: { key: SortDir; label: string }[] = [
  { key: "asc", label: "↑ Croissant" },
  { key: "desc", label: "↓ Décroissant" },
];

const time = (value: string) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Grille de la watchlist : tri (avec sens), durée, note TMDB et retrait. */
export function WatchlistBoard({ kind, items }: { kind: MediaKind; items: WatchlistItem[] }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [rows, setRows] = useState(items);
  useEffect(() => {
    setRows(items);
  }, [items]);
  const [sort, setSort] = useState<WatchlistSort>("date");
  const [dir, setDir] = useState<SortDir>("desc");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sorts = SORTS.filter((s) => s.key !== "duree" || isFilm);

  const sorted = useMemo(() => {
    const copy = [...rows];
    const mul = dir === "asc" ? 1 : -1;
    const byDate = (a: WatchlistItem, b: WatchlistItem) => time(b.createdAt) - time(a.createdAt);
    if (sort === "date") return copy.sort((a, b) => (time(a.createdAt) - time(b.createdAt)) * mul);
    const value = (it: WatchlistItem): number | null => {
      switch (sort) {
        case "score":
          return it.score;
        case "note":
          return it.voteAverage && it.voteAverage > 0 ? it.voteAverage : null;
        case "annee":
          return it.year;
        case "duree":
          return it.runtime;
        default:
          return time(it.createdAt);
      }
    };
    return copy.sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va == null && vb == null) return byDate(a, b);
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * mul || byDate(a, b);
    });
  }, [rows, sort, dir]);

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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <nav className="flex flex-nowrap gap-1 sm:flex-wrap sm:gap-1.5" aria-label="Trier la watchlist">
            {sorts.map((s) => (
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
          <nav className="flex flex-nowrap gap-1 sm:flex-wrap sm:gap-1.5" aria-label="Sens du tri">
            {DIRS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setDir(d.key)}
                aria-pressed={dir === d.key}
                className={`whitespace-nowrap px-1.5 py-1.5 text-[10px] transition-colors duration-200 sm:px-3 sm:text-[11px] ${
                  dir === d.key ? "chip chip-active" : "chip"
                }`}
              >
                {d.label}
              </button>
            ))}
          </nav>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {sorted.map((item) => (
          <li key={item.id}>
            <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[0_14px_36px_rgba(0,0,0,0.4)]">
              <Link
                href={`${base}/${item.tmdbId}`}
                className="flex flex-1 flex-col"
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
                    className="transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
                  />
                  {item.score != null && (
                    <span className="absolute left-2 top-2">
                      <ScoreRing score={item.score} />
                    </span>
                  )}
                  {item.voteAverage != null && item.voteAverage > 0 ? (
                    <span
                      title="Note TMDB"
                      className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-white backdrop-blur-sm"
                    >
                      <span aria-hidden="true" className="text-accent">
                        ★
                      </span>
                      {item.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10
                    </span>
                  ) : null}
                  {isFilm && item.runtime ? (
                    <span className="absolute bottom-2 right-2 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-white backdrop-blur-sm">
                      {formatRuntime(item.runtime)}
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-1 flex-col gap-1 px-3 pb-3 pt-2.5">
                  <span
                    title={item.title}
                    className="line-clamp-2 font-display text-[15px] uppercase leading-[1.05] text-fg transition-colors duration-200 group-hover:text-accent"
                  >
                    {item.title}
                  </span>
                  <span className="mt-auto text-[11px] tabular-nums leading-none text-faint">{item.year ?? "—"}</span>
                </span>
              </Link>
              <button
                type="button"
                disabled={busyId === item.tmdbId}
                onClick={() => void remove(item)}
                aria-label={`Retirer ${item.title} de ma watchlist`}
                title="Retirer de ma watchlist"
                className="absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-sm transition-colors duration-200 hover:border-accent hover:bg-black/80 hover:text-accent disabled:opacity-60"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
                <span className="sr-only">{busyId === item.tmdbId ? "Retrait…" : "Retirer de ma watchlist"}</span>
              </button>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
