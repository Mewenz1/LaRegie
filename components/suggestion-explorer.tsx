"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CountryFlag } from "./country-flag";
import { DirectorLink } from "./director-link";
import { COUNTRY_FR } from "@/lib/countries";
import { formatRuntime, formatSeriesLength } from "@/lib/film-analysis";
import { Poster } from "./poster";
import { SeenToggle } from "./seen-toggle";
import { ScoreBreakdownPanel } from "./score-breakdown";
import { ScoreRing } from "./score-ring";
import type { ScoreBreakdown } from "@/lib/recommend";
import { StarPicker } from "./star-picker";
import { SeasonRatings, type SeasonRatingRow } from "./season-ratings";
import { WatchlistButton } from "./watchlist-button";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { Provider, SuggestionView } from "@/lib/types";

/** Nombre de suggestions affichées d'abord, puis ajoutées par paquets. */
const REVEAL_PAGE = 30;

const TYPE_LABEL: Record<Provider["type"], string> = {
  flatrate: "Abonnement",
  free: "Gratuit",
  ads: "Avec pub",
};

function providerInitials(name: string) {
  const cleaned = name.replace(/[^A-Za-z0-9+ ]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

function ProviderDots({ providers }: { providers: Provider[] }) {
  if (!providers.length) return null;
  return (
    <div className="flex items-center gap-1.5">
      {providers.slice(0, 4).map((p) => (
        <span key={`${p.code}-${p.type}`} className="provider-dot" title={p.name}>
          {p.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logo} alt={p.name} loading="lazy" />
          ) : (
            <span aria-hidden="true">{providerInitials(p.name)}</span>
          )}
          <span className="sr-only">{p.name}</span>
        </span>
      ))}
      {providers.length > 4 && (
        <span className="provider-dot">
          <span aria-hidden="true">+{providers.length - 4}</span>
        </span>
      )}
    </div>
  );
}

/** « Réalisation » pour un film, « Création » pour une série. */
function creditLabel(item: SuggestionView) {
  return item.mediaKind === "film" ? "Réalisation" : "Création";
}

/** Un nom de pays, ou un code ISO encore présent dans d'anciennes données. */
function countryLabel(name: string | null | undefined) {
  if (!name) return "Pays inconnu";
  return COUNTRY_FR[name.toUpperCase()] ?? name;
}

function Card({
  item,
  onOpen,
  rateable,
  stars,
  busy,
  onRate,
  compact,
  onExclude,
}: {
  item: SuggestionView;
  onOpen: (item: SuggestionView, el: HTMLButtonElement) => void;
  rateable: boolean;
  stars: number;
  busy: boolean;
  onRate: (stars: number) => void;
  compact: boolean;
  onExclude: (item: SuggestionView) => void;
}) {
  return (
    <article className="suggestion-card group relative flex h-full flex-col rounded-card border border-line bg-panel">
      <div className="relative">
        <button
          type="button"
          onClick={(e) => onOpen(item, e.currentTarget)}
          className="block aspect-[2/3] w-full overflow-hidden rounded-t-card bg-raised text-left focus-visible:outline-offset-[-3px]"
          aria-label={`Voir la fiche de ${item.title}`}
        >
          <span className="relative block h-full w-full">
            <Poster
              title={item.title}
              poster={item.poster}
              kindLabel={item.mediaKind === "film" ? "Film" : "Série"}
              year={item.year}
              tmdbId={item.tmdbId}
              kind={item.mediaKind}
            />
            <span className="absolute left-2 top-2">
              <ScoreRing score={item.score} />
            </span>
            <span className="absolute inset-x-2 bottom-2 flex items-center">
              <ProviderDots providers={item.providers} />
            </span>
            <span className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-wall" />
          </span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExclude(item);
          }}
          aria-label={`Exclure ${item.title} des propositions`}
          title="Exclure des propositions"
          className="exclude-btn absolute right-0 top-0 z-10 grid h-11 w-11 cursor-pointer place-items-center focus-visible:outline-offset-2 sm:right-2 sm:top-2 sm:h-7 sm:w-7"
        >
          <svg viewBox="0 0 16 16" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4" />
          </svg>
        </button>
      </div>

      <div className={`flex flex-1 flex-col ${compact ? "px-2.5 pb-3 pt-2.5" : "px-3.5 pb-4 pt-3"}`}>
        <h3
          className={`line-clamp-2 min-h-[2.1em] break-words font-display uppercase leading-[1.05] tracking-[0.01em] ${compact ? "text-[16px]" : "text-[19px]"}`}
        >
          <button
            type="button"
            onClick={(e) => onOpen(item, e.currentTarget)}
            className="text-left text-fg transition-colors duration-200 hover:text-accent"
          >
            {item.title}
          </button>
        </h3>
        <p
          className={`label flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-faint ${
            compact ? "mt-1.5 text-[10px]" : "mt-2"
          }`}
        >
          {item.countryName && (
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <CountryFlag name={item.countryName} />
              {countryLabel(item.countryName)}
            </span>
          )}
          <span className="truncate">{[item.year, item.genres.slice(0, 2).join(" · ")].filter(Boolean).join(" — ")}</span>
        </p>
        {/* Toujours deux lignes réservées : la carte garde la même forme avec ou sans réalisateur. */}
        <p
          className={`line-clamp-2 min-h-[3.25em] break-words leading-relaxed text-muted ${
            compact ? "mt-1.5 text-[12px]" : "mt-2 text-[13px]"
          }`}
        >
          {item.director ? (
            <>
              <span className="label mr-1.5 text-faint">{creditLabel(item)}</span>
              <DirectorLink name={item.director} id={item.directorId ?? null} />
            </>
          ) : (
            item.reason ?? ""
          )}
        </p>
        {/* Même hauteur pour toutes les cartes, disponible en France ou non. */}
        <p
          className={`${compact ? "mb-1.5 min-h-[1.3em] text-[10px]" : "mb-2 min-h-[1.5em] text-[11px]"} ${
            item.providers.length ? "invisible" : "text-accent-2"
          }`}
          aria-hidden={item.providers.length ? "true" : undefined}
        >
          {item.providers.length ? "\u00a0" : "Non disponible en France"}
        </p>
        {rateable && (
          <div
            className={`mt-auto hidden border-t border-line-soft pt-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-2 sm:gap-y-1 ${
              compact ? "sm:pt-1.5" : ""
            }`}
          >
            <span className="label text-faint">Ma note</span>
            <StarPicker value={stars} disabled={busy} onSelect={onRate} size={compact ? "sm" : "md"} />
          </div>
        )}
      </div>
    </article>
  );
}

function DetailPanel({
  item,
  onClose,
  rateable,
  stars,
  busy,
  onRate,
  seen,
  onToggleSeen,
  date,
  onDateChange,
  error,
  onWatchlistChange,
  onKeep,
}: {
  item: SuggestionView;
  onClose: () => void;
  rateable: boolean;
  stars: number;
  busy: boolean;
  onRate: (stars: number) => void;
  seen: boolean;
  onToggleSeen: () => void;
  /** Jour de visionnage « AAAA-MM-JJ » (null : aucun), undefined tant qu'il n'est pas connu. */
  date: string | null | undefined;
  onDateChange: (date: string) => void;
  error?: string | null;
  /** Garde la carte à l'écran quand le titre est ajouté à la watchlist. */
  onWatchlistChange?: (inWatchlist: boolean) => void;
  /** Garde le panneau ouvert même quand le recalcul retire la série des propositions. */
  onKeep?: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [lengthLabel, setLengthLabel] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<ScoreBreakdown | null>(null);
  // Séries : étoiles choisies avant de demander « Vus en entier ? », puis saisons à noter.
  const [tvAsk, setTvAsk] = useState(false);
  const [tvPendingStars, setTvPendingStars] = useState(0);
  const [tvSeasons, setTvSeasons] = useState<SeasonRatingRow[] | null>(null);
  const [tvLoading, setTvLoading] = useState(false);
  const [tvError, setTvError] = useState<string | null>(null);

  useEffect(() => {
    setTvAsk(false);
    setTvPendingStars(0);
    setTvSeasons(null);
    setTvLoading(false);
    setTvError(null);
  }, [item.tmdbId]);

  // Détail du % de correspondance : mêmes composantes que la fiche titre.
  useEffect(() => {
    setBreakdown(null);
    if (item.demo || item.tmdbId <= 0) return;
    let alive = true;
    fetch(`/api/match?kind=${item.mediaKind}&id=${item.tmdbId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { breakdown?: ScoreBreakdown } | null) => {
        if (alive && json?.breakdown && Array.isArray(json.breakdown.parts)) setBreakdown(json.breakdown);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [item.mediaKind, item.tmdbId, item.demo]);

  // Durée (film) ou saisons et épisodes (série) : chargés à l'ouverture du panneau.
  useEffect(() => {
    setLengthLabel(null);
    if (item.demo) return;
    let alive = true;
    fetch(`/api/title-info?kind=${item.mediaKind}&id=${item.tmdbId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((info: { runtime?: number | null; seasons?: number | null; episodes?: number | null } | null) => {
        if (!alive || !info) return;
        const text =
          item.mediaKind === "film"
            ? info.runtime
              ? formatRuntime(info.runtime)
              : null
            : formatSeriesLength(info.seasons ?? null, info.episodes ?? null) || null;
        setLengthLabel(text);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [item.mediaKind, item.tmdbId, item.demo]);

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // La démo est signalée par la source du profil : de vrais titres récents ont aussi un identifiant au-dessus de 900000.
  const isDemo = Boolean(item.demo);
  const isSeries = item.mediaKind === "tv" && !isDemo;

  function handleStars(n: number) {
    if (!isSeries) {
      onRate(n);
      return;
    }
    setTvPendingStars(n);
    setTvAsk(true);
    setTvError(null);
    setTvSeasons(null);
  }

  function confirmWholeSeries() {
    const n = tvPendingStars;
    setTvAsk(false);
    setTvPendingStars(0);
    if (n > 0) onRate(n);
  }

  async function showSeriesSeasons() {
    setTvAsk(false);
    setTvLoading(true);
    setTvError(null);
    setTvPendingStars(0);
    try {
      const res = await fetch("/api/watching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId: item.tmdbId }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Ajout impossible à enregistrer.");
      onKeep?.();
      const sres = await fetch(`/api/tv-seasons?tmdbId=${item.tmdbId}`);
      const sjson = (await sres.json().catch(() => ({}))) as { seasons?: SeasonRatingRow[]; error?: string };
      if (!sres.ok || !Array.isArray(sjson.seasons)) {
        throw new Error(sjson.error || "Saisons indisponibles pour le moment.");
      }
      setTvSeasons(sjson.seasons);
    } catch (err) {
      setTvError(err instanceof Error ? err.message : "Saisons indisponibles pour le moment.");
    } finally {
      setTvLoading(false);
    }
  }
  const letterboxd = isDemo
    ? `https://letterboxd.com/search/${encodeURIComponent(item.title)}/`
    : `https://letterboxd.com/tmdb/${item.tmdbId}/`;
  // Series Graph utilise l'identifiant TMDB de la série.
  const seriesGraph = isDemo ? null : `https://seriesgraph.com/show/${item.tmdbId}`;
  const tmdb = item.tmdbLink ?? `https://www.themoviedb.org/search?query=${encodeURIComponent(item.title)}`;

  // Portail dans body : le panneau passe au-dessus de la barre du haut (z-40).
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="detail-titre">
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer le panneau"
        className="fade-in absolute inset-0 cursor-default bg-overlay"
        tabIndex={-1}
      />
      <aside className="panel-in quick-panel relative flex h-full w-full max-w-[460px] flex-col overflow-y-auto overflow-x-hidden overscroll-x-contain">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-night px-5 py-3">
          <span className="label text-faint">
            {item.mediaKind === "film" ? "Fiche film" : "Fiche série"}
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-full border border-line px-3 py-1 text-xs text-muted transition-colors duration-200 hover:border-accent hover:text-fg"
          >
            Fermer
          </button>
        </div>

        <div className="space-y-7 p-5">
          <div className="flex gap-4">
            <div className="relative w-[112px] shrink-0 overflow-hidden rounded-card border border-line bg-raised" style={{ aspectRatio: "2 / 3" }}>
              <Poster title={item.title} poster={item.poster} kindLabel={item.mediaKind === "film" ? "Film" : "Série"} year={item.year} tmdbId={item.tmdbId} kind={item.mediaKind} />
            </div>
            <div className="min-w-0">
              <h2 id="detail-titre" className="max-sm:break-words font-display text-[28px] uppercase leading-[0.98] tracking-[0.01em]">
                {item.title}
              </h2>
              <p className="label mt-2 text-faint">
                {[item.year, item.genres.join(", "), lengthLabel].filter(Boolean).join(" — ")}
              </p>
              <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                <CountryFlag name={item.countryName ?? ""} />
                {countryLabel(item.countryName)}
              </p>
              {item.director && (
                <p className="mt-2 text-xs text-muted">
                  <span className="label mr-1.5 text-faint">{creditLabel(item)}</span>
                  <DirectorLink name={item.director} id={item.directorId ?? null} className="text-fg" />
                </p>
              )}
              <div className="mt-3 flex items-center gap-3">
                <ScoreRing score={item.score} />
                <div className="text-[11px] leading-tight text-faint">
                  <p className="font-semibold tabular-nums text-fg">{item.score} % de correspondance</p>
                  <p className="tabular-nums">Note TMDB {item.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10</p>
                </div>
              </div>
              <ScoreBreakdownPanel breakdown={breakdown} />
            </div>
          </div>

          <div className="rounded-card border border-line bg-inset p-4">
            {item.reason && <p className="text-sm leading-relaxed text-fg">{item.reason}</p>}
            <p className={`text-xs leading-relaxed text-muted ${item.reason ? "mt-2" : ""}`}>{item.common}</p>
          </div>

          {rateable && (
            <>
              {!isDemo && !isSeries && (
                <Link
                  href={`${item.mediaKind === "film" ? "/films" : "/series"}/${item.tmdbId}`}
                  className="chip w-fit px-3.5 py-1.5 text-xs font-medium sm:hidden"
                >
                  Détail
                  <span aria-hidden="true">→</span>
                </Link>
              )}
            <div className="rounded-card border border-line bg-inset px-4 py-3">
              <div
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${
                  isDemo ? "justify-center" : "justify-between"
                }`}
              >
                {isSeries ? (
                  <>
                    <StarPicker
                      value={tvAsk || tvLoading ? tvPendingStars : stars}
                      disabled={busy || tvLoading}
                      onSelect={handleStars}
                      size="xl"
                      className="max-sm:w-full max-sm:justify-center"
                    />
                    <Link
                      href={`/series/${item.tmdbId}`}
                      className="chip inline-flex px-3.5 py-1.5 text-xs font-medium"
                    >
                      Détail
                    </Link>
                  </>
                ) : (
                  <>
                    {!isDemo && (
                      <Link
                        href={`${item.mediaKind === "film" ? "/films" : "/series"}/${item.tmdbId}`}
                        className="chip hidden px-3.5 py-1.5 text-xs font-medium sm:inline-flex"
                      >
                        Détail
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                    <StarPicker
                      value={stars}
                      disabled={busy}
                      onSelect={onRate}
                      size="xl"
                      className="max-sm:w-full max-sm:justify-center"
                    />
                  </>
                )}
              </div>
              {isSeries && tvAsk && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-3">
                  <span className="text-xs font-semibold text-fg">Vus en entier ?</span>
                  <button
                    type="button"
                    disabled={busy || tvLoading}
                    onClick={confirmWholeSeries}
                    className="chip px-3 py-1 text-[11px] font-semibold transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    disabled={busy || tvLoading}
                    onClick={() => void showSeriesSeasons()}
                    className="chip px-3 py-1 text-[11px] font-semibold transition-colors duration-200 hover:border-accent/60 hover:text-accent disabled:opacity-60"
                  >
                    Non
                  </button>
                </div>
              )}
              {isSeries && tvLoading && (
                <p className="mt-3 border-t border-line-soft pt-3 text-[11px] text-faint" role="status">
                  Enregistrement…
                </p>
              )}
              {isSeries && tvError && (
                <p className="mt-3 text-[11px] text-accent-2" role="alert">
                  {tvError}
                </p>
              )}
              {isSeries && tvSeasons && (
                <div className="mt-3 border-t border-line-soft pt-3">
                  <p className="text-[11px] leading-relaxed text-muted">
                    Série ajoutée à « En cours de visionnage ». Note les saisons que tu as vues.
                  </p>
                  <div className="mt-3">
                    <SeasonRatings tmdbId={item.tmdbId} title={item.title} seasons={tvSeasons} />
                  </div>
                </div>
              )}
              {!isDemo && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-soft pt-3">
                  <span className="text-xs text-muted">
                    {stars > 0 ? "Vu" : seen ? "Vu, non noté" : "Non vu, non noté"}
                  </span>
                  <SeenToggle
                    seen={seen}
                    disabled={busy}
                    onToggle={onToggleSeen}
                    label={stars > 0 ? "Vu" : "Vu sans note"}
                    title={
                      seen
                        ? stars > 0
                          ? "Retirer de tes vus (la note est supprimée)"
                          : "Retirer de tes vus"
                        : "Marquer comme vu sans note"
                    }
                    ariaLabel={
                      seen
                        ? "Retirer ce titre de tes vus"
                        : "Marquer ce titre comme vu sans note"
                    }
                  />
                </div>
              )}
              {(stars > 0 || seen) && (
                <label className="mt-3 flex items-center justify-between gap-3 border-t border-line-soft pt-3 text-xs text-muted">
                  <span>Vu le</span>
                  <input
                    type="date"
                    value={date ?? ""}
                    disabled={busy}
                    onChange={(e) => onDateChange(e.target.value)}
                    aria-label="Jour de visionnage"
                    className="rounded-[4px] border border-line bg-panel px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
                  />
                </label>
              )}
              {error && (
                <p className="mt-2 text-[11px] text-accent-2" role="alert">
                  {error}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-soft pt-3">
                <span className="text-xs text-muted">À voir plus tard</span>
                <WatchlistButton
                  kind={item.mediaKind}
                  tmdbId={item.tmdbId}
                  title={item.title}
                  year={item.year}
                  poster={item.poster}
                  initial={Boolean(item.inWatchlist)}
                  onChange={onWatchlistChange}
                />
              </div>
            </div>
            </>
          )}

          <section>
            <h3 className="label text-faint">Synopsis</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {item.overview || "Synopsis indisponible en français pour ce titre."}
            </p>
          </section>

          <section>
            <h3 className="label text-faint">Disponible en France</h3>
            {item.providers.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {item.providers.map((p) => (
                  <li
                    key={`${p.code}-${p.type}`}
                    className="flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-[11px] text-fg"
                  >
                    <span className="provider-dot" aria-hidden="true">
                      {p.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.logo} alt="" loading="lazy" />
                      ) : (
                        <span>{providerInitials(p.name)}</span>
                      )}
                    </span>
                    {p.name}
                    <span className="text-faint">{TYPE_LABEL[p.type]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-accent-2">Non disponible en France pour le moment.</p>
            )}
          </section>

          <section>
            <h3 className="label text-faint">Pays de production</h3>
            <p className="mt-2 flex items-center gap-2 text-sm text-muted">
              <CountryFlag name={item.countryName ?? ""} />
              {countryLabel(item.countryName)}
            </p>
          </section>

          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href={tmdb}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-ink transition-colors duration-200 hover:bg-accent/90"
            >
              Voir sur TMDB
            </a>
            {item.mediaKind === "film" ? (
              <a
                href={letterboxd}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-line px-4 py-2 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
              >
                Voir sur Letterboxd
              </a>
            ) : (
              <>
                {seriesGraph && (
                  <a
                    href={seriesGraph}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-line px-4 py-2 text-xs text-fg transition-colors duration-200 hover:border-accent hover:text-accent"
                  >
                    Voir sur Series Graph
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export function SuggestionExplorer({
  items,
  rateable = false,
  ratings = {},
  compact = false,
  needsSync = false,
  pageSize = REVEAL_PAGE,
  totalCount,
  loadMore,
}: {
  items: SuggestionView[];
  /** Affiche les étoiles pour noter chaque titre (sans compte, par genre). */
  rateable?: boolean;
  /** Notes déjà données, par identifiant TMDB (0,5 à 5 étoiles). */
  ratings?: Record<number, number>;
  /** Cartes plus petites, 4 par ligne sur grand écran. */
  compact?: boolean;
  /** Des notes ont changé depuis le dernier calcul : recalculer en arrivant sur la page. */
  needsSync?: boolean;
  /** Nombre de suggestions chargées par paquet (30 par défaut). */
  pageSize?: number;
  /** Nombre total de suggestions disponibles, quand la suite se charge à la demande. */
  totalCount?: number;
  /** Charge le paquet suivant depuis le serveur (par genre : 20 puis 20 de plus). */
  loadMore?: (offset: number, limit: number) => Promise<SuggestionView[]>;
}) {
  const [selected, setSelected] = useState<SuggestionView | null>(null);
  // Type figé au montage : la liste peut devenir vide après un recalcul, le type reste bon.
  const [kind] = useState<"film" | "tv">(() => (items[0]?.mediaKind === "tv" ? "tv" : "film"));
  const { syncing, schedule, ensure } = useRecommendationsSync(kind);
  const autoSyncDone = useRef(false);
  useEffect(() => {
    // Recommandations marquées à recalculer (note changée) : on les met à jour tout de suite.
    if (!needsSync || autoSyncDone.current) return;
    autoSyncDone.current = true;
    ensure();
  }, [needsSync, ensure]);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<string | null>(null);
  const restoreFocusRef = useRef<{ title: string; until: number } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);
  // Titres exclus : retirés de la liste tout de suite, sans attendre le serveur.
  const [hiddenIds, setHiddenIds] = useState<Set<number>>(() => new Set());
  // Notes et statut « vu » modifiés sur place : la carte reste visible pour changer les étoiles.
  const [starsById, setStarsById] = useState<Record<number, number>>(() => ({ ...ratings }));
  const [seenIds, setSeenIds] = useState<Set<number>>(() => new Set());
  // Jour de visionnage par titre (fiche détail), quand il est connu.
  const [dateById, setDateById] = useState<Record<number, string | null>>({});
  // Titres gardés à l'écran même quand le recalcul les retire de la liste du serveur.
  const [keptItems, setKeptItems] = useState<SuggestionView[]>([]);
  // Paquets suivants chargés à la demande (page Par genre : 20 puis 20 de plus).
  const page = Math.max(1, pageSize);
  const [extraItems, setExtraItems] = useState<SuggestionView[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const visible = useMemo(() => {
    const all = extraItems.length ? [...items, ...extraItems] : items;
    const base = all.filter((i) => !hiddenIds.has(i.tmdbId));
    const baseIds = new Set(base.map((i) => i.tmdbId));
    const extra = keptItems.filter((i) => !baseIds.has(i.tmdbId) && !hiddenIds.has(i.tmdbId));
    return [...base, ...extra];
  }, [items, extraItems, hiddenIds, keptItems]);
  // Affichage par paquets : la page s'affiche vite, le reste arrive en descendant.
  const [shownCount, setShownCount] = useState(page);
  const moreRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setExtraItems([]);
    setShownCount(page);
    setLoadingMore(false);
    setLoadError(null);
    setExhausted(false);
  }, [items, page]);
  const shown = (() => {
    const pageItems = visible.slice(0, shownCount);
    const keptIds = new Set(keptItems.map((item) => item.id));
    const keptAfter = visible.slice(shownCount).filter((item) => keptIds.has(item.id));
    return keptAfter.length ? [...pageItems, ...keptAfter] : pageItems;
  })();
  const serverTotal = totalCount != null ? Math.max(totalCount, items.length) : null;
  const totalAvailable =
    serverTotal != null ? Math.max(shown.length, serverTotal - Math.min(hiddenIds.size, serverTotal)) : visible.length;
  const hasMore = shown.length < totalAvailable && !exhausted;
  const revealMore = useCallback(async () => {
    if (loadingMore) return;
    // Le paquet suivant est déjà en mémoire : on l'affiche tout de suite.
    if (visible.length > shownCount) {
      setShownCount((count) => count + page);
      return;
    }
    if (loadMore && !exhausted && (totalCount == null || shownCount < totalCount - hiddenIds.size)) {
      setLoadingMore(true);
      setLoadError(null);
      try {
        const known = new Set([...items, ...extraItems].map((i) => i.tmdbId));
        const next = await loadMore(items.length + extraItems.length, page);
        const fresh = next.filter((i) => !known.has(i.tmdbId));
        if (fresh.length === 0) {
          setExhausted(true);
        } else {
          setExtraItems((prev) => [...prev, ...fresh]);
          setShownCount((count) => count + fresh.length);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Chargement impossible.");
      } finally {
        setLoadingMore(false);
      }
      return;
    }
    setShownCount((count) => Math.min(count + page, totalAvailable));
  }, [
    loadingMore,
    visible.length,
    shownCount,
    page,
    loadMore,
    exhausted,
    totalCount,
    hiddenIds.size,
    items,
    extraItems,
    totalAvailable,
  ]);
  useEffect(() => {
    if (!hasMore || loadError) return;
    const el = moreRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void revealMore();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadError, revealMore]);
  const starsOf = useCallback(
    (item: SuggestionView) => (item.tmdbId in starsById ? starsById[item.tmdbId] : (ratings[item.tmdbId] ?? 0)),
    [starsById, ratings],
  );
  const seenOf = useCallback(
    (item: SuggestionView) => starsOf(item) > 0 || seenIds.has(item.tmdbId),
    [starsOf, seenIds],
  );
  const keepItem = useCallback((item: SuggestionView) => {
    setKeptItems((prev) => (prev.some((i) => i.tmdbId === item.tmdbId) ? prev : [...prev, item]));
  }, []);
  // Croix « exclure » : demande de confirmation avant d'enregistrer.
  const [pendingExclude, setPendingExclude] = useState<SuggestionView | null>(null);
  const [excludeBusy, setExcludeBusy] = useState(false);
  const [excludeError, setExcludeError] = useState<string | null>(null);
  const [excludedNotice, setExcludedNotice] = useState<{ title: string; kind: SuggestionView["mediaKind"] } | null>(null);

  const requestExclude = useCallback((item: SuggestionView) => {
    setExcludeError(null);
    setPendingExclude(item);
  }, []);

  const cancelExclude = useCallback(() => {
    if (excludeBusy) return;
    setPendingExclude(null);
    setExcludeError(null);
  }, [excludeBusy]);

  useEffect(() => {
    if (!pendingExclude) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !excludeBusy) cancelExclude();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingExclude, excludeBusy, cancelExclude]);

  const open = useCallback((item: SuggestionView, el: HTMLButtonElement) => {
    triggerRef.current = el;
    titleRef.current = item.title;
    setSelected(item);
  }, []);

  const close = useCallback(() => {
    const previous = triggerRef.current;
    const title = titleRef.current;
    setSelected(null);
    if (title) restoreFocusRef.current = { title, until: Date.now() + 2500 };
    const findCurrent = () =>
      title
        ? [...document.querySelectorAll<HTMLButtonElement>('article.suggestion-card button[aria-label^="Voir la fiche de "]')].find(
            (b) => b.getAttribute("aria-label") === `Voir la fiche de ${title}`,
          ) ?? null
        : null;
    const target = previous?.isConnected ? previous : findCurrent();
    target?.focus();
  }, []);

  // Après une fermeture, un rafraîchissement serveur peut déplacer la carte et
  // retirer le focus : on le rend au déclencheur tant que l'utilisateur n'a pas
  // choisi un autre élément.
  useEffect(() => {
    if (selected) return;
    const pending = restoreFocusRef.current;
    if (!pending || Date.now() > pending.until) return;
    const label = `Voir la fiche de ${pending.title}`;
    const active = document.activeElement;
    if (active && active !== document.body && active.getAttribute("aria-label") !== label) {
      restoreFocusRef.current = null;
      return;
    }
    const button = [...document.querySelectorAll<HTMLButtonElement>('article.suggestion-card button[aria-label^="Voir la fiche de "]')].find(
      (b) => b.getAttribute("aria-label") === label,
    );
    if (button && active !== button) button.focus();
  }, [selected, visible]);

  // Après le rafraîchissement serveur, un titre retiré ne figure plus dans items :
  // on oublie son identifiant masqué.
  useEffect(() => {
    setHiddenIds((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set([...prev].filter((id) => items.some((i) => i.tmdbId === id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  // Un titre noté quitte les propositions : la fiche ouverte se ferme.
  useEffect(() => {
    if (selected && !visible.some((i) => i.id === selected.id)) setSelected(null);
  }, [visible, selected]);

  // Jour de visionnage enregistré d'un titre (forcé : relu après une note).
  const loadDate = useCallback(async (item: SuggestionView, force = false) => {
    try {
      const res = await fetch(`/api/entry-date?kind=${item.mediaKind}&tmdbId=${item.tmdbId}`);
      if (!res.ok) return;
      const json = (await res.json().catch(() => ({}))) as { date?: string | null };
      const value = typeof json.date === "string" ? json.date.slice(0, 10) : null;
      setDateById((prev) => (!force && item.tmdbId in prev ? prev : { ...prev, [item.tmdbId]: value }));
    } catch {
      // Le champ de date reste vide ; la note seule est enregistrée.
    }
  }, []);

  const changeDate = useCallback(
    async (item: SuggestionView, date: string) => {
      const previous = dateById[item.tmdbId] ?? null;
      setBusyId(item.tmdbId);
      setRateError(null);
      setDateById((prev) => ({ ...prev, [item.tmdbId]: date || null }));
      try {
        const res = await fetch("/api/entry-date", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: item.mediaKind, tmdbId: item.tmdbId, date: date || null }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(json.error || "Date impossible à enregistrer.");
      } catch (err) {
        setDateById((prev) => ({ ...prev, [item.tmdbId]: previous }));
        setRateError(err instanceof Error ? err.message : "Date impossible à enregistrer.");
      } finally {
        setBusyId(null);
      }
    },
    [dateById],
  );

  // Enregistre la note. La carte reste à l'écran avec ses étoiles pour pouvoir
  // les modifier ; les recommandations se recalculent en arrière-plan.
  const rate = useCallback(
    async (item: SuggestionView, stars: number) => {
      const previous = starsOf(item);
      setBusyId(item.tmdbId);
      setRateError(null);
      setStarsById((prev) => ({ ...prev, [item.tmdbId]: stars }));
      keepItem(item);
      try {
        const res = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: item.mediaKind, tmdbId: item.tmdbId, stars }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
        // Le titre vient d'entrer dans les vus : on relit son jour de visionnage.
        void loadDate(item, true);
        // Recalcule les recommandations pour tenir compte de la nouvelle note.
        schedule();
        // Prévient la liste « Mes titres notés » et le bouton « Actualiser les préférences ».
        window.dispatchEvent(
          new CustomEvent("regie:rated", {
            detail: {
              kind: item.mediaKind,
              tmdbId: item.tmdbId,
              title: item.title,
              year: item.year,
              poster: item.poster,
              stars,
            },
          }),
        );
      } catch (err) {
        // Échec : la note revient à sa valeur précédente et le message s'affiche.
        setStarsById((prev) => ({ ...prev, [item.tmdbId]: previous }));
        setRateError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
      } finally {
        setBusyId(null);
      }
    },
    [keepItem, loadDate, schedule, starsOf],
  );

  // Enlève un titre des vus (sa note est supprimée) ou le marque vu sans note.
  // La carte reste à l'écran ; le recalcul la remettra dans les propositions si besoin.
  const toggleSeen = useCallback(
    async (item: SuggestionView) => {
      const next = !seenOf(item);
      setBusyId(item.tmdbId);
      setRateError(null);
      try {
        const res = await fetch("/api/seen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: item.mediaKind, tmdbId: item.tmdbId, seen: next }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string; seen?: boolean };
        if (!res.ok) throw new Error(json.error || "Statut « vu » impossible à enregistrer.");
        const seenNow = typeof json.seen === "boolean" ? json.seen : next;
        if (seenNow) {
          setSeenIds((prev) => new Set(prev).add(item.tmdbId));
        } else {
          setSeenIds((prev) => {
            const n = new Set(prev);
            n.delete(item.tmdbId);
            return n;
          });
          setStarsById((prev) => ({ ...prev, [item.tmdbId]: 0 }));
        }
        keepItem(item);
        schedule();
        window.dispatchEvent(
          new CustomEvent("regie:rated", {
            detail: {
              kind: item.mediaKind,
              tmdbId: item.tmdbId,
              title: item.title,
              year: item.year,
              poster: item.poster,
              stars: seenNow ? starsOf(item) : 0,
            },
          }),
        );
      } catch (err) {
        setRateError(err instanceof Error ? err.message : "Statut « vu » impossible à enregistrer.");
      } finally {
        setBusyId(null);
      }
    },
    [keepItem, schedule, seenOf, starsOf],
  );

  async function confirmExclude() {
    if (!pendingExclude || excludeBusy) return;
    const item = pendingExclude;
    setExcludeBusy(true);
    setExcludeError(null);
    try {
      const res = await fetch("/api/excluded", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          kind: item.mediaKind,
          tmdbId: item.tmdbId,
          title: item.title,
          year: item.year,
          poster: item.poster,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Exclusion impossible.");
      setHiddenIds((prev) => new Set(prev).add(item.tmdbId));
      setKeptItems((prev) => prev.filter((i) => i.tmdbId !== item.tmdbId));
      setExcludedNotice({ title: item.title, kind: item.mediaKind });
      setPendingExclude(null);
    } catch (err) {
      setExcludeError(err instanceof Error ? err.message : "Exclusion impossible.");
    } finally {
      setExcludeBusy(false);
    }
  }

  // Fiche ouverte : on lit le jour de visionnage déjà enregistré pour ce titre.
  useEffect(() => {
    if (!selected || !rateable || selected.demo) return;
    if (selected.tmdbId in dateById) return;
    void loadDate(selected);
  }, [selected, rateable, dateById, loadDate]);

  if (!visible.length) {
    return (
      <div className="card-surface p-8 text-center">
        <p className="font-display text-2xl uppercase">Aucune suggestion pour ces filtres.</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
          Essaie le mode « Toutes les plateformes », décoche quelques plateformes, ou ajoute des notes
          sur ton profil pour élargir l&apos;analyse.
        </p>
      </div>
    );
  }

  return (
    <>
      {rateable && (
        <div className="space-y-2">
          {rateError && (
            <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
              {rateError}
            </p>
          )}
          {(busyId != null || syncing) && (
            <p className="text-xs text-muted" role="status">
              {busyId != null ? "Enregistrement de la note…" : SYNC_LABEL}
            </p>
          )}
        </div>
      )}
      {excludedNotice && (
        <p className="mb-3 text-xs leading-relaxed text-muted" role="status">
          « {excludedNotice.title} » exclu des propositions.{" "}
          <Link
            href={`/exclues?type=${excludedNotice.kind}`}
            className="text-accent underline underline-offset-2 hover:text-accent/80"
          >
            Voir les titres exclus
          </Link>
        </p>
      )}
      {visible.length === 0 ? (
        <p className="card-surface p-6 text-sm text-muted">Mise à jour des propositions…</p>
      ) : (
        <div
          className={
            compact
              ? "list-in grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-3 lg:grid-cols-4"
              : "list-in grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3"
          }
        >
          {shown.map((item) => (
            <Card
              key={item.id}
              item={item}
              onOpen={open}
              rateable={rateable}
              stars={starsOf(item)}
              busy={busyId === item.tmdbId}
              onRate={(stars) => void rate(item, stars)}
              compact={compact}
              onExclude={requestExclude}
            />
          ))}
        </div>
      )}
      {hasMore && (
        <div ref={moreRef} className="mt-10 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => void revealMore()}
            disabled={loadingMore}
            className="chip px-5 py-2.5 text-sm font-semibold text-fg hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {loadingMore
              ? "Chargement…"
              : `Afficher ${Math.min(page, Math.max(0, totalAvailable - shown.length))} suggestion${
                  Math.min(page, Math.max(0, totalAvailable - shown.length)) > 1 ? "s" : ""
                } de plus`}
          </button>
          <p className="text-[11px] text-faint">
            {shown.length} sur {totalAvailable} affichées
          </p>
          {loadError && (
            <p className="text-[11px] text-accent-2" role="alert">
              {loadError}
            </p>
          )}
        </div>
      )}
      {pendingExclude && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exclude-titre"
        >
          <button
            type="button"
            onClick={cancelExclude}
            aria-label="Fermer"
            className="fade-in absolute inset-0 cursor-default bg-overlay"
            tabIndex={-1}
          />
          <div className="quick-panel relative w-full max-w-sm rounded-panel border border-line bg-panel-solid p-5">
            <p className="label text-accent">Exclure des propositions</p>
            <h2 id="exclude-titre" className="mt-2 font-display text-2xl uppercase leading-none">
              Exclure « {pendingExclude.title} » ?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Ce titre ne sera plus proposé. Tu le retrouveras dans « Exclus » pour le noter ou l&apos;enlever de la
              liste.
            </p>
            {excludeError && (
              <p className="mt-3 text-xs text-accent-2" role="alert">
                {excludeError}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={cancelExclude}
                disabled={excludeBusy}
                autoFocus
                className="rounded-full border border-line px-4 py-2 text-sm text-fg transition-colors duration-200 hover:border-accent hover:text-accent disabled:opacity-60"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void confirmExclude()}
                disabled={excludeBusy}
                className="rounded-full bg-accent-2 px-4 py-2 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-accent-2/90 disabled:opacity-60"
              >
                {excludeBusy ? "Exclusion…" : "Exclure"}
              </button>
            </div>
          </div>
        </div>
      )}
      {selected && (
        <DetailPanel
          item={selected}
          onClose={close}
          rateable={rateable}
          stars={starsOf(selected)}
          busy={busyId === selected.tmdbId}
          onRate={(stars) => void rate(selected, stars)}
          seen={seenOf(selected)}
          onToggleSeen={() => void toggleSeen(selected)}
          date={dateById[selected.tmdbId]}
          onDateChange={(date) => void changeDate(selected, date)}
          error={rateError}
          onWatchlistChange={(inWatchlist) => {
            if (inWatchlist) keepItem(selected);
          }}
          onKeep={() => keepItem(selected)}
        />
      )}
    </>
  );
}
