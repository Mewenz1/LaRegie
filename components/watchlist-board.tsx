"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { todayIso } from "@/lib/agenda";
import { formatRuntime } from "@/lib/film-analysis";
import { Poster } from "./poster";
import { ScoreRing } from "./score-ring";
import { SortMenu } from "./sort-menu";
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
  seasons: number | null;
  /** Date de sortie en salle en France « AAAA-MM-JJ » (films), ou null. */
  releaseDate?: string | null;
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
  { key: "asc", label: "Croissant" },
  { key: "desc", label: "Décroissant" },
];

const time = (value: string) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
};

function formatReleaseDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Étiquette de sortie en salle : à venir, ou récente (60 jours). */
function releaseBadge(value: string | null | undefined): { label: string; accent: boolean } | null {
  if (!value) return null;
  const today = todayIso();
  if (value > today) return { label: `Sortie en salle le ${formatReleaseDate(value)}`, accent: true };
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${value}T00:00:00Z`)) / 86400000;
  if (days <= 60) return { label: `En salle depuis le ${formatReleaseDate(value)}`, accent: false };
  return null;
}

function ReleaseBadge({ date }: { date: string | null | undefined }) {
  const badge = releaseBadge(date);
  if (!badge) return null;
  return (
    <span
      className={`mt-1.5 inline-block rounded-pill px-2 py-0.5 text-[10px] font-semibold ${
        badge.accent ? "bg-accent-soft text-accent" : "bg-inset text-muted"
      }`}
    >
      {badge.label}
    </span>
  );
}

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
  const today = todayIso();
  const upcoming = rows
    .filter((r) => r.releaseDate && r.releaseDate > today)
    .sort((a, b) => (a.releaseDate ?? "").localeCompare(b.releaseDate ?? ""));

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
      {upcoming.length > 0 && (
        <section className="rounded-card border border-line bg-panel p-4" aria-label="Sorties à venir en salle">
          <p className="label text-faint">Sorties à venir en salle</p>
          <ul className="mt-2 space-y-1.5">
            {upcoming.map((item) => (
              <li key={item.id}>
                <Link
                  href={`${base}/${item.tmdbId}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[13px] text-fg transition-colors duration-200 hover:text-accent"
                >
                  <span className="min-w-0 truncate font-semibold">{item.title}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-faint">
                    {item.releaseDate ? formatReleaseDate(item.releaseDate) : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SortMenu value={sort} options={sorts} onSelect={setSort} ariaLabel="Trier la watchlist" />
        <SortMenu value={dir} options={DIRS} onSelect={setDir} label="Ordre" ariaLabel="Sens du tri" />
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {sorted.map((item) => (
          <li key={item.id}>
            <article className="suggestion-card group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-panel">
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
                  {item.score != null && (
                    <span className="absolute left-2 top-2">
                      <ScoreRing score={item.score} />
                    </span>
                  )}
                </span>
                <span className="block px-3 pb-1 pt-3">
                  <span
                    title={item.title}
                    className="line-clamp-2 font-display text-[16px] uppercase leading-[1.05] text-fg transition-colors duration-200 group-hover:text-accent"
                  >
                    {item.title}
                  </span>
                  {isFilm && <ReleaseBadge date={item.releaseDate} />}
                  <span className="mt-2 flex flex-nowrap items-center gap-x-1 overflow-hidden whitespace-nowrap text-[10px] leading-none text-faint sm:gap-x-1.5 sm:text-[11px]">
                    {item.year != null && <span className="tabular-nums">{item.year}</span>}
                    {isFilm && item.runtime ? (
                      <>
                        <span aria-hidden="true">{item.year != null ? "·" : null}</span>
                        <span className="tabular-nums">{formatRuntime(item.runtime)}</span>
                      </>
                    ) : null}
                    {!isFilm && item.seasons != null && item.seasons > 0 ? (
                      <>
                        <span aria-hidden="true">{item.year != null ? "·" : null}</span>
                        <span className="tabular-nums">
                          {item.seasons} saison{item.seasons > 1 ? "s" : ""}
                        </span>
                      </>
                    ) : null}
                    {item.voteAverage != null && item.voteAverage > 0 ? (
                      <>
                        {(item.year != null || (isFilm && item.runtime) || (!isFilm && item.seasons != null && item.seasons > 0)) && <span aria-hidden="true">·</span>}
                        <span
                          title="Note TMDB"
                          className="inline-flex items-center gap-1 font-semibold tabular-nums text-accent"
                        >
                          <span aria-hidden="true">★</span>
                          {item.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10
                        </span>
                      </>
                    ) : null}
                  </span>
                </span>
              </Link>
              <div className="px-3 pb-2.5 pt-2">
                <button
                  type="button"
                  disabled={busyId === item.tmdbId}
                  onClick={() => void remove(item)}
                  aria-label={`Retirer ${item.title} de ma watchlist`}
                  className="w-full rounded-full border border-transparent py-1.5 text-[11px] text-faint transition-colors duration-200 hover:border-line hover:text-accent disabled:opacity-60"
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
