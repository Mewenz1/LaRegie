"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StarPicker } from "./star-picker";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";

type Kind = "film" | "tv";

export type RatedItem = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  stars: number;
};

type SearchResult = {
  tmdbId: number;
  title: string;
  year: number | null;
  poster: string | null;
  voteAverage: number;
};

export function NotesBoard({ kind, rated }: { kind: Kind; rated: RatedItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const { syncing, schedule } = useRecommendationsSync(kind);

  const noun = kind === "film" ? "film" : "série";
  const base = kind === "film" ? "/films" : "/series";
  // Titres notés depuis les propositions (sans recharger la page).
  const [extraRated, setExtraRated] = useState<RatedItem[]>([]);
  useEffect(() => {
    setExtraRated([]);
  }, [rated]);
  useEffect(() => {
    function onRated(e: Event) {
      const d = (e as CustomEvent<{ kind?: string; tmdbId: number; title: string; year: number | null; poster: string | null; stars: number }>).detail;
      if (!d || d.kind !== kind) return;
      setExtraRated((prev) =>
        d.stars > 0
          ? [
              { tmdbId: d.tmdbId, title: d.title, year: d.year, poster: d.poster, stars: d.stars },
              ...prev.filter((r) => r.tmdbId !== d.tmdbId),
            ]
          : prev.filter((r) => r.tmdbId !== d.tmdbId),
      );
    }
    window.addEventListener("regie:rated", onRated);
    return () => window.removeEventListener("regie:rated", onRated);
  }, [kind]);
  const allRated = [...extraRated.filter((e) => !rated.some((r) => r.tmdbId === e.tmdbId)), ...rated];
  const starsOf = (tmdbId: number) => allRated.find((r) => r.tmdbId === tmdbId)?.stars ?? 0;

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setError("Tape au moins deux lettres.");
      return;
    }
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/search?kind=${kind}&q=${encodeURIComponent(q)}`);
      const json = (await res.json().catch(() => ({}))) as { results?: SearchResult[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Recherche impossible.");
      setResults(json.results ?? []);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche impossible.");
    } finally {
      setSearching(false);
    }
  }

  async function send(body: { tmdbId: number; stars: number | null }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ...body }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      schedule();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="label text-faint">{kind === "film" ? "Ajouter un film vu" : "Ajouter une série vue"}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Cherche {kind === "film" ? "un film" : "une série"}, puis donne-lui de 0,5 à 5 étoiles (par demi-étoile). Ensuite,
          « Actualiser les préférences » recalcule les propositions à partir de toutes tes notes.
        </p>
        <form onSubmit={onSearch} className="mt-3 flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={kind === "film" ? "Titre d'un film" : "Titre d'une série"}
            className="field min-w-0 flex-1 px-3 py-2.5 text-[15px] text-fg placeholder:text-faint/70 focus:outline-none"
            aria-label={`Chercher un ${noun}`}
          />
          <button
            type="submit"
            disabled={searching || busy}
            className="shrink-0 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent/90 disabled:opacity-60"
          >
            {searching ? "Cherche…" : "Chercher"}
          </button>
        </form>
      </div>

      {searched && results.length === 0 && !searching && (
        <p className="text-xs text-muted">Aucun titre trouvé. Essaie avec le titre original ou une autre orthographe.</p>
      )}

      {results.length > 0 && (
        <ul className="space-y-2">
          {results.map((r) => (
            <li key={r.tmdbId} className="rounded-card border border-line bg-inset p-2">
              <Link
                href={`${base}/${r.tmdbId}`}
                className="group flex items-center gap-3"
                aria-label={`Voir la fiche de ${r.title}`}
              >
                {r.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.poster} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
                ) : (
                  <span className="h-16 w-11 shrink-0 rounded bg-raised" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg transition-colors duration-200 group-hover:text-accent">
                    {r.title}
                  </p>
                  <p className="text-[11px] text-faint">
                    {[r.year, `TMDB ${r.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`]
                      .filter(Boolean)
                      .join(" — ")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-faint sm:hidden">Ouvrir la fiche pour noter</p>
                </div>
              </Link>
              <div className="mt-2 hidden border-t border-line-soft pt-2 sm:flex sm:items-center sm:justify-between sm:gap-3">
                <span className="label text-faint">Ma note</span>
                <StarPicker
                  value={starsOf(r.tmdbId)}
                  disabled={busy}
                  onSelect={(n) => void send({ tmdbId: r.tmdbId, stars: n })}
                  label="Note sur 5 étoiles"
                  sizeClass="text-xl"
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {(busy || syncing) && (
        <p className="text-xs text-muted" role="status">
          {busy ? "Enregistrement de la note…" : SYNC_LABEL}
        </p>
      )}
      {error && (
        <p className="text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}

      <div className="border-t border-line-soft pt-4">
        <h2 className="label text-faint">
          Mes {kind === "film" ? "films" : "séries"} notés ou vus ({allRated.length})
        </h2>
        {allRated.length === 0 ? (
          <p className="mt-2 text-xs text-muted">Aucune note pour l&apos;instant.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {allRated.map((r) => (
              <li key={r.tmdbId} className="rounded-card border border-line bg-inset p-2">
                <div className="flex items-center gap-3">
                  <Link
                    href={`${base}/${r.tmdbId}`}
                    className="group flex min-w-0 flex-1 items-center gap-3"
                    aria-label={`Voir la fiche de ${r.title}`}
                  >
                    {r.poster ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.poster} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
                    ) : (
                      <span className="h-16 w-11 shrink-0 rounded bg-raised" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-fg transition-colors duration-200 group-hover:text-accent">
                        {r.title}
                      </p>
                      <p className="text-[11px] text-faint">
                        {[
                          r.year,
                          r.stars > 0
                            ? `${r.stars.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/5 étoiles`
                            : "Vu, non noté",
                        ]
                          .filter(Boolean)
                          .join(" — ")}
                      </p>
                      <p className="mt-0.5 text-[11px] text-faint sm:hidden">Ouvrir la fiche pour noter</p>
                    </div>
                  </Link>
                  {r.stars > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void send({ tmdbId: r.tmdbId, stars: null })}
                      className="shrink-0 rounded-full border border-line px-2.5 py-1.5 text-[11px] text-muted transition-colors duration-200 hover:border-accent hover:text-fg disabled:opacity-60"
                      title="Efface seulement la note : le titre reste dans tes vus"
                    >
                      Retirer la note
                    </button>
                  )}
                </div>
                <div className="mt-2 hidden border-t border-line-soft pt-2 sm:flex sm:items-center sm:justify-between sm:gap-3">
                  <span className="label text-faint">Ma note</span>
                  <StarPicker
                    value={r.stars}
                    disabled={busy}
                    onSelect={(n) => void send({ tmdbId: r.tmdbId, stars: n })}
                    label="Note sur 5 étoiles"
                    sizeClass="text-xl"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
