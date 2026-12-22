"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { usePosterMap } from "./poster-overrides";
import { effectivePoster } from "@/lib/poster-key";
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

export function NotesBoard({ kind, rated, recent }: { kind: Kind; rated: RatedItem[]; recent: RatedItem[] }) {
  const router = useRouter();
  const posterMap = usePosterMap();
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
  // Liste affichée : les 10 derniers titres ajoutés, du plus récent au plus ancien.
  const shownRecent = [
    ...extraRated.filter((e) => e.stars > 0 && !recent.some((r) => r.tmdbId === e.tmdbId)),
    ...recent,
  ].slice(0, 10);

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
          « Actualiser les propositions » recalcule la liste à partir de toutes tes notes.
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
                {effectivePoster(posterMap, kind, r.tmdbId, r.poster) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={effectivePoster(posterMap, kind, r.tmdbId, r.poster) ?? ""} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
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
                  size="lg"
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

      {shownRecent.length > 0 && (
        <div className="border-t border-line-soft pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="label text-faint">
              {kind === "film" ? "Derniers films vus" : "Dernières séries vues"} ({shownRecent.length})
            </h2>
            <Link
              href={`/vus?type=${kind}`}
              className="text-[11px] text-muted underline underline-offset-2 transition-colors duration-200 hover:text-accent"
            >
              Voir tous mes {kind === "film" ? "films" : "séries"} vus ({allRated.length})
            </Link>
          </div>
          <ul className="mt-3 space-y-2">
            {shownRecent.map((r) => (
              <li key={r.tmdbId} className="rounded-card border border-line bg-inset p-2">
                <div className="flex items-center gap-3">
                  <Link
                    href={`${base}/${r.tmdbId}`}
                    className="group flex min-w-0 flex-1 items-center gap-3"
                    aria-label={`Voir la fiche de ${r.title}`}
                  >
                    {effectivePoster(posterMap, kind, r.tmdbId, r.poster) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={effectivePoster(posterMap, kind, r.tmdbId, r.poster) ?? ""} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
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
                    size="lg"
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
