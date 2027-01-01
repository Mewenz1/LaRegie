"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Poster } from "./poster";
import { ScoreRing } from "./score-ring";
import { SortMenu } from "./sort-menu";
import { genreSlug } from "@/lib/slug";
import type { FilmographyItem } from "@/lib/tmdb";

type SortKey = "score" | "note" | "annee" | "popularite";
type Dir = "desc" | "asc";

/** Nombre de titres affichés d'abord, puis ajoutés à chaque clic (multiple des grilles 3 à 5 colonnes). */
const PAGE_SIZE = 20;
/** Titres demandés par requête au serveur pour le % de recommandation. */
const SCORE_CHUNK = 12;

const SORTS: { key: SortKey; label: string }[] = [
  { key: "score", label: "Recommandation" },
  { key: "note", label: "Note TMDB" },
  { key: "annee", label: "Année" },
  { key: "popularite", label: "Popularité" },
];

const ORDERS: { key: Dir; label: string }[] = [
  { key: "desc", label: "Décroissant" },
  { key: "asc", label: "Croissant" },
];

function sortItems(
  items: FilmographyItem[],
  key: SortKey,
  dir: Dir,
  scores: Record<number, number | null>,
): FilmographyItem[] {
  const valueOf = (item: FilmographyItem): number | null => {
    if (key === "score") {
      const v = scores[item.tmdbId];
      return typeof v === "number" ? v : null;
    }
    if (key === "note") return item.voteAverage > 0 ? item.voteAverage : null;
    if (key === "annee") return item.year;
    return item.popularity;
  };
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const va = valueOf(a);
    const vb = valueOf(b);
    if (va == null && vb == null) return a.title.localeCompare(b.title, "fr");
    if (va == null) return 1;
    if (vb == null) return -1;
    if (va !== vb) return (va - vb) * sign;
    return (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, "fr");
  });
}

function FilmographyGrid({
  items,
  kind,
  scores,
  seen,
}: {
  items: FilmographyItem[];
  kind: "film" | "tv";
  scores: Record<number, number | null>;
  seen: Set<number>;
}) {
  const isFilm = kind === "film";
  // Halo au survol, comme les autres cartes du site : bleu pour les films, rose pour les séries.
  const hoverClass = isFilm
    ? "hover:border-[#3462f0] hover:shadow-[0_0_34px_rgba(52,98,240,0.42)]"
    : "hover:border-[#ff4fae] hover:shadow-[0_0_34px_rgba(255,79,174,0.42)]";

  return (
    <ul className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
      {items.map((item) => {
        const score = scores[item.tmdbId];
        const isSeen = seen.has(item.tmdbId);
        return (
          <li key={item.tmdbId}>
            <Link
              href={isFilm ? `/films/${item.tmdbId}` : `/series/${item.tmdbId}`}
              aria-label={`Voir la fiche de ${item.title}`}
              className={`group block overflow-hidden rounded-card border border-line bg-panel transition-[border-color,box-shadow] duration-200 ${hoverClass}`}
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
                {isSeen ? (
                  <span
                    className="watched-eye absolute left-2 top-2 z-10 grid h-7 w-7 place-items-center"
                    title="Déjà vu"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-[19px] w-[19px]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span className="sr-only">Déjà vu</span>
                  </span>
                ) : (
                  typeof score === "number" && (
                    <span className="absolute left-2 top-2">
                      <ScoreRing score={score} />
                    </span>
                  )
                )}
              </span>
              <span className="block px-2 pb-2 pt-1.5">
                <span className="block truncate font-display text-[12px] uppercase leading-tight text-fg transition-colors duration-200 group-hover:text-accent">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-faint">
                  {[item.year, item.genres[0]].filter(Boolean).join(" · ") || "—"}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Filmographie d'une personne dans l'espace en cours : films ou séries seulement,
 * comme les autres pages du site. Chaque titre ouvre sa fiche.
 */
export function PersonFilmography({
  items,
  kind,
  seenIds,
  initialOnlySeen = false,
}: {
  items: FilmographyItem[];
  kind: "film" | "tv";
  /** Titres déjà vus dans cet espace : identifiants TMDB. */
  seenIds: number[];
  /** N'afficher que les titres vus (lien venant des statistiques). */
  initialOnlySeen?: boolean;
}) {
  const isFilm = kind === "film";
  const [sortKey, setSortKey] = useState<SortKey>("popularite");
  const [dir, setDir] = useState<Dir>("desc");
  const [onlySeen, setOnlySeen] = useState(initialOnlySeen);
  const [exclude, setExclude] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [scores, setScores] = useState<Record<number, number | null>>({});
  const requestedRef = useRef<Set<number>>(new Set());
  const excludeRef = useRef<HTMLDetailsElement>(null);

  const seen = useMemo(() => new Set(seenIds), [seenIds]);

  const genres = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      for (const g of item.genres) {
        const slug = genreSlug(g);
        if (slug && !map.has(slug)) map.set(slug, g);
      }
    }
    return [...map.entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }, [items]);
  const activeGenre = exclude ? genres.find((g) => g.slug === exclude) : undefined;

  const seenCount = useMemo(() => items.filter((item) => seen.has(item.tmdbId)).length, [items, seen]);
  const filtered = useMemo(() => {
    let list = onlySeen ? items.filter((item) => seen.has(item.tmdbId)) : items;
    if (exclude) list = list.filter((item) => !item.genres.some((g) => genreSlug(g) === exclude));
    return list;
  }, [items, exclude, onlySeen, seen]);
  const sorted = useMemo(() => sortItems(filtered, sortKey, dir, scores), [filtered, sortKey, dir, scores]);
  const shown = sorted.slice(0, visible);
  const rest = sorted.length - shown.length;

  // % de recommandation : pour les titres visibles, ou pour toute la liste si le tri par recommandation est choisi.
  useEffect(() => {
    const source = sortKey === "score" ? filtered : shown;
    const ids = source.map((item) => item.tmdbId).filter((id) => !requestedRef.current.has(id));
    if (!ids.length) return;
    for (const id of ids) requestedRef.current.add(id);
    for (let i = 0; i < ids.length; i += SCORE_CHUNK) {
      const chunk = ids.slice(i, i + SCORE_CHUNK);
      void fetch("/api/match/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, ids: chunk }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<{ scores?: Record<string, number> }>) : null))
        .then((json) => {
          setScores((prev) => {
            const next = { ...prev };
            for (const id of chunk) {
              const v = json?.scores?.[String(id)];
              next[id] = typeof v === "number" ? Math.round(v) : null;
            }
            return next;
          });
        })
        .catch(() => {
          setScores((prev) => {
            const next = { ...prev };
            for (const id of chunk) next[id] = null;
            return next;
          });
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, sortKey, filtered, shown]);

  const loadingScores = sortKey === "score" && filtered.some((item) => scores[item.tmdbId] === undefined);

  if (items.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted">
        {isFilm ? "Aucun film dans cette filmographie." : "Aucune série dans cette filmographie."}
      </p>
    );
  }

  // Menus déroulants : même habillage que le menu du profil dans l'en-tête.
  const menuClass =
    "absolute left-0 z-30 mt-2 hidden max-h-64 w-56 max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-panel border border-line bg-panel-solid/95 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl group-open:block";
  const itemClass = (active: boolean) =>
    `block w-full rounded-card px-3 py-2 text-left text-sm transition-colors duration-200 hover:bg-raised hover:text-accent ${
      active ? "bg-raised font-semibold text-accent" : "text-fg"
    }`;
  const summaryClass = (active = false) =>
    `chip max-w-full cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-[12px] [&::-webkit-details-marker]:hidden ${
      active ? "chip-active" : ""
    }`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setOnlySeen((v) => !v);
            setVisible(PAGE_SIZE);
          }}
          aria-pressed={onlySeen}
          className={`chip cursor-pointer px-3 py-1.5 text-[12px] ${onlySeen ? "chip-active" : ""}`}
        >
          {isFilm ? "Vus" : "Vues"} ({seenCount})
        </button>
        <SortMenu
          value={sortKey}
          options={SORTS}
          onSelect={(key) => {
            setSortKey(key);
            setVisible(PAGE_SIZE);
          }}
          ariaLabel="Trier la filmographie"
        />
        <SortMenu value={dir} options={ORDERS} onSelect={setDir} label="Ordre" ariaLabel="Ordre du tri" />

        {genres.length > 0 && (
          <details ref={excludeRef} data-menu="" className="group relative min-w-0 max-w-full shrink-0">
            <summary className={summaryClass(Boolean(activeGenre))}>
              <span className="truncate">{activeGenre ? `Sans ${activeGenre.name}` : "Exclure un genre"}</span>
              <span aria-hidden="true" className="text-faint transition-transform duration-200 group-open:rotate-180">
                ▾
              </span>
            </summary>
            <ul className={menuClass} aria-label="Exclure un genre">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setExclude(null);
                    setVisible(PAGE_SIZE);
                    excludeRef.current?.removeAttribute("open");
                  }}
                  aria-current={exclude ? undefined : "true"}
                  className={itemClass(!exclude)}
                >
                  Aucun genre exclu
                </button>
              </li>
              {genres.map((g) => (
                <li key={g.slug}>
                  <button
                    type="button"
                    onClick={() => {
                      setExclude(g.slug);
                      setVisible(PAGE_SIZE);
                      excludeRef.current?.removeAttribute("open");
                    }}
                    aria-current={g.slug === exclude ? "true" : undefined}
                    className={itemClass(g.slug === exclude)}
                  >
                    {g.name}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {loadingScores && (
        <p className="text-xs text-muted" role="status">
          Calcul des recommandations…
        </p>
      )}

      <section aria-labelledby="filmographie">
        <h2 id="filmographie" className="label text-faint">
          {onlySeen
            ? isFilm
              ? "Films vus"
              : "Séries vues"
            : isFilm
              ? "Films"
              : "Séries"}
        </h2>
        {filtered.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            {onlySeen
              ? isFilm
                ? "Tu n'as vu aucun de ses films."
                : "Tu n'as vu aucune de ses séries."
              : isFilm
                ? "Aucun film avec ce genre."
                : "Aucune série avec ce genre."}
          </p>
        ) : (
          <>
            <FilmographyGrid items={shown} kind={kind} scores={scores} seen={seen} />
            {rest > 0 && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  className="chip px-4 py-2 text-[12px]"
                >
                  {isFilm
                    ? `Afficher plus de films (${rest} restant${rest > 1 ? "s" : ""})`
                    : `Afficher plus de séries (${rest} restante${rest > 1 ? "s" : ""})`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
