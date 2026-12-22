"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Poster } from "./poster";
import type { MediaKind } from "@/lib/types";

export type WatchlistItem = {
  id: string;
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
};

/** Grille de la watchlist : fiche du titre et retrait de la watchlist. */
export function WatchlistBoard({ kind, items }: { kind: MediaKind; items: WatchlistItem[] }) {
  const router = useRouter();
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const noun = isFilm ? "film" : "série";
  const [rows, setRows] = useState(items);
  useEffect(() => {
    setRows(items);
  }, [items]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {rows.map((item) => (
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
                </span>
                <span className="block px-3 pb-2 pt-3">
                  <span className="block truncate font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                    {item.title}
                  </span>
                  <span className="label mt-1.5 block text-faint">
                    {[item.year, isFilm ? "Film" : "Série"].filter(Boolean).join(" · ") || "—"}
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
