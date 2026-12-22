"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePosterMap } from "./poster-overrides";
import { effectivePoster } from "@/lib/poster-key";
import type { MediaKind } from "@/lib/types";

type ApiHit = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  voteAverage: number;
  voteCount: number;
};

type Hit = ApiHit & { kind: MediaKind };

async function searchKind(kind: MediaKind, q: string): Promise<ApiHit[]> {
  const res = await fetch(`/api/search?kind=${kind}&q=${encodeURIComponent(q)}`);
  const json = (await res.json().catch(() => ({}))) as { results?: ApiHit[]; error?: string };
  if (!res.ok) throw new Error(json.error || "Recherche impossible.");
  return json.results ?? [];
}

/** Loupe de la barre du haut : cherche un film ou une série et ouvre sa fiche. */
export function HeaderSearch() {
  const pathname = usePathname() ?? "";
  const posterMap = usePosterMap();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Ouvre/ferme : remet la recherche à zéro et redonne le focus au champ.
  useEffect(() => {
    if (!open) {
      reqId.current++;
      setQuery("");
      setHits([]);
      setSearched(false);
      setLoading(false);
      setError(null);
      return;
    }
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      reqId.current++;
      setHits([]);
      setSearched(false);
      setLoading(false);
      setError(null);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    const timer = setTimeout(async () => {
      try {
        const [films, tv] = await Promise.all([searchKind("film", q), searchKind("tv", q)]);
        if (id !== reqId.current) return;
        // Mélange les deux listes en gardant l'ordre de pertinence de chacune.
        const merged: Hit[] = [];
        const max = Math.max(films.length, tv.length);
        for (let i = 0; i < max; i++) {
          if (films[i]) merged.push({ ...films[i], kind: "film" });
          if (tv[i]) merged.push({ ...tv[i], kind: "tv" });
        }
        setHits(merged);
        setSearched(true);
      } catch (err) {
        if (id !== reqId.current) return;
        setHits([]);
        setSearched(true);
        setError(err instanceof Error ? err.message : "Recherche impossible.");
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open]);

  const trimmed = query.trim();

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Rechercher un film ou une série"
        title="Rechercher un film ou une série"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-fg transition-colors duration-200 hover:border-accent hover:text-accent sm:h-9 sm:w-9"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4.2-4.2" />
        </svg>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-night/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Rechercher un film ou une série"
            className="fixed inset-x-3 top-[4.5rem] z-50 mx-auto max-w-xl sm:inset-x-5 sm:top-20"
          >
            <div className="card-surface overflow-hidden bg-panel-solid shadow-2xl">
              <div className="flex items-center gap-2 border-b border-line px-3">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 text-faint"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m20 20-4.2-4.2" />
                </svg>
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher un film ou une série"
                  aria-label="Rechercher un film ou une série"
                  className="min-w-0 flex-1 bg-transparent px-1 py-3 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer la recherche"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg leading-none text-muted transition-colors duration-200 hover:bg-raised hover:text-fg"
                >
                  ×
                </button>
              </div>

              <div className="max-h-[65vh] overflow-y-auto p-2">
                {trimmed.length < 2 ? (
                  <p className="px-2 py-3 text-xs text-muted">Tape au moins deux lettres pour chercher un film ou une série.</p>
                ) : loading && hits.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted" role="status">
                    Recherche…
                  </p>
                ) : error ? (
                  <p className="px-2 py-3 text-xs text-accent-2" role="alert">
                    {error}
                  </p>
                ) : searched && hits.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted">Aucun film ni série trouvé pour « {trimmed} ».</p>
                ) : (
                  <ul className="space-y-0.5">
                    {hits.map((h) => (
                      <li key={`${h.kind}-${h.tmdbId}`}>
                        <Link
                          href={`/${h.kind === "film" ? "films" : "series"}/${h.tmdbId}`}
                          onClick={() => setOpen(false)}
                          className="group flex items-center gap-3 rounded-card px-2 py-2 transition-colors duration-200 hover:bg-raised"
                        >
                          {effectivePoster(posterMap, h.kind, h.tmdbId, h.poster) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={effectivePoster(posterMap, h.kind, h.tmdbId, h.poster) ?? ""} alt="" className="h-14 w-10 shrink-0 rounded object-cover" loading="lazy" />
                          ) : (
                            <span className="h-14 w-10 shrink-0 rounded bg-raised" aria-hidden="true" />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-fg transition-colors duration-200 group-hover:text-accent">
                              {h.title}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-faint">
                              {[h.kind === "film" ? "Film" : "Série", h.year].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          <span className="label shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                            {h.kind === "film" ? "Film" : "Série"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
