"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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

function StarRow({
  value,
  disabled,
  onSelect,
}: {
  value: number;
  disabled: boolean;
  onSelect: (stars: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="Note sur 5 étoiles">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(n)}
          aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 5`}
          aria-pressed={value >= n}
          className={`px-0.5 text-xl leading-none transition-colors duration-150 disabled:opacity-50 ${
            value >= n ? "text-accent" : "text-faint hover:text-accent"
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function NotesBoard({ kind, rated }: { kind: Kind; rated: RatedItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const noun = kind === "film" ? "film" : "série";
  const starsOf = (tmdbId: number) => rated.find((r) => r.tmdbId === tmdbId)?.stars ?? 0;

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
        <h2 className="label text-faint">Ajouter un {noun} vu</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Cherche un titre, puis donne-lui de 1 à 5 étoiles. Les propositions se recalculent aussitôt.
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
            <li key={r.tmdbId} className="flex items-center gap-3 rounded-card border border-line bg-inset p-2">
              {r.poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.poster} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
              ) : (
                <span className="h-16 w-11 shrink-0 rounded bg-raised" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-fg">{r.title}</p>
                <p className="text-[11px] text-faint">
                  {[r.year, `TMDB ${r.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10`]
                    .filter(Boolean)
                    .join(" — ")}
                </p>
              </div>
              <StarRow value={starsOf(r.tmdbId)} disabled={busy} onSelect={(n) => void send({ tmdbId: r.tmdbId, stars: n })} />
            </li>
          ))}
        </ul>
      )}

      {busy && (
        <p className="text-xs text-muted" role="status">
          Enregistrement et recalcul des propositions… quelques secondes.
        </p>
      )}
      {error && (
        <p className="text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}

      <div className="border-t border-line-soft pt-4">
        <h2 className="label text-faint">
          Mes {kind === "film" ? "films" : "séries"} notés ({rated.length})
        </h2>
        {rated.length === 0 ? (
          <p className="mt-2 text-xs text-muted">Aucune note pour l&apos;instant.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {rated.map((r) => (
              <li key={r.tmdbId} className="flex items-center gap-3 rounded-card border border-line bg-inset p-2">
                {r.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.poster} alt="" className="h-16 w-11 shrink-0 rounded object-cover" loading="lazy" />
                ) : (
                  <span className="h-16 w-11 shrink-0 rounded bg-raised" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{r.title}</p>
                  <p className="text-[11px] text-faint">
                    {[r.year, `${r.stars.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/5 étoiles`]
                      .filter(Boolean)
                      .join(" — ")}
                  </p>
                </div>
                <StarRow value={r.stars} disabled={busy} onSelect={(n) => void send({ tmdbId: r.tmdbId, stars: n })} />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send({ tmdbId: r.tmdbId, stars: null })}
                  className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11px] text-muted transition-colors duration-200 hover:border-accent hover:text-fg disabled:opacity-60"
                >
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
