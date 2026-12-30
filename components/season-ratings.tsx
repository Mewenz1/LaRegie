"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StarPicker } from "./star-picker";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { SeasonRatingRow } from "@/lib/seasons";

export type { SeasonRatingRow };

type EpisodeRow = {
  number: number;
  name: string;
  overview: string | null;
  airDate: string | null;
  still: string | null;
  voteAverage: number;
  voteCount: number;
  runtime: number | null;
};

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatReleaseDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return LONG_DATE.format(date);
}

/** Notes et dates de fin par saison d'une série. La note de la série est leur moyenne. */
export function SeasonRatings({
  tmdbId,
  title,
  seasons,
}: {
  tmdbId: number;
  title: string;
  seasons: SeasonRatingRow[];
}) {
  const router = useRouter();
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [dates, setDates] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Épisodes par saison ouverte : chargés à la demande depuis TMDB.
  const [openSeason, setOpenSeason] = useState<number | null>(null);
  const [episodesBySeason, setEpisodesBySeason] = useState<Record<number, EpisodeRow[]>>({});
  const [episodesLoading, setEpisodesLoading] = useState<number | null>(null);
  const [episodesError, setEpisodesError] = useState<Record<number, string>>({});
  // Épisodes marqués « vus » : clé « saison:épisode ». Chargés une fois à la première ouverture.
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [seenLoaded, setSeenLoaded] = useState(false);
  const [seenBusy, setSeenBusy] = useState<string | null>(null);
  const [seasonBusy, setSeasonBusy] = useState<number | null>(null);
  const seenRequested = useRef(false);
  const { syncing, schedule } = useRecommendationsSync("tv");

  useEffect(() => {
    setRatings({});
    setDates({});
    setOpenSeason(null);
    setEpisodesBySeason({});
    setEpisodesLoading(null);
    setEpisodesError({});
    setSeen({});
    setSeenLoaded(false);
    setSeenBusy(null);
    setSeasonBusy(null);
    seenRequested.current = false;
  }, [tmdbId]);

  const ratingOf = (s: SeasonRatingRow) => (ratings[s.number] !== undefined ? ratings[s.number] : s.rating);
  const dateOf = (s: SeasonRatingRow) => dates[s.number] ?? (s.watchedAt ? s.watchedAt.slice(0, 10) : "");

  async function loadSeen(force = false) {
    if (seenRequested.current && !force) return;
    seenRequested.current = true;
    try {
      const res = await fetch(`/api/episode-seen?tmdbId=${tmdbId}`);
      const json = (await res.json().catch(() => ({}))) as { seen?: { season: number; episode: number }[] };
      if (!res.ok || !Array.isArray(json.seen)) throw new Error("seen");
      const next: Record<string, boolean> = {};
      for (const row of json.seen) next[`${row.season}:${row.episode}`] = true;
      setSeen(next);
      setSeenLoaded(true);
    } catch {
      // Sans la liste, les cases restent décochées ; on réessaiera à la prochaine ouverture.
      seenRequested.current = false;
    }
  }

  async function toggleAll(season: number, episodes: EpisodeRow[], next: boolean) {
    if (!episodes.length) return;
    const keys = episodes.map((ep) => `${season}:${ep.number}`);
    setSeen((prev) => {
      const copy = { ...prev };
      for (const key of keys) copy[key] = next;
      return copy;
    });
    setSeasonBusy(season);
    setError(null);
    try {
      const res = await fetch("/api/episode-seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, season, all: true, seen: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
    } catch (err) {
      setSeen((prev) => {
        const copy = { ...prev };
        for (const key of keys) copy[key] = !next;
        return copy;
      });
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSeasonBusy((cur) => (cur === season ? null : cur));
    }
  }

  async function toggleSeen(season: number, episode: number) {
    const key = `${season}:${episode}`;
    const next = !seen[key];
    setSeen((prev) => ({ ...prev, [key]: next }));
    setSeenBusy(key);
    setError(null);
    try {
      const res = await fetch("/api/episode-seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, season, episode, seen: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
    } catch (err) {
      setSeen((prev) => ({ ...prev, [key]: !next }));
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSeenBusy((cur) => (cur === key ? null : cur));
    }
  }

  async function toggleSeason(season: number) {
    if (openSeason === season) {
      setOpenSeason(null);
      return;
    }
    setOpenSeason(season);
    void loadSeen();
    if (episodesBySeason[season] || episodesLoading === season) return;
    setEpisodesLoading(season);
    setEpisodesError((prev) => {
      const next = { ...prev };
      delete next[season];
      return next;
    });
    try {
      const res = await fetch(`/api/season-episodes?tmdbId=${tmdbId}&season=${season}`);
      const json = (await res.json().catch(() => ({}))) as { episodes?: EpisodeRow[]; error?: string };
      if (!res.ok || !Array.isArray(json.episodes)) {
        throw new Error(json.error || "Épisodes indisponibles pour le moment.");
      }
      setEpisodesBySeason((prev) => ({ ...prev, [season]: json.episodes ?? [] }));
    } catch (err) {
      setEpisodesError((prev) => ({
        ...prev,
        [season]: err instanceof Error ? err.message : "Épisodes indisponibles pour le moment.",
      }));
    } finally {
      setEpisodesLoading((cur) => (cur === season ? null : cur));
    }
  }

  async function save(season: number, body: { stars?: number | null; date?: string | null }) {
    setBusy(season);
    setError(null);
    try {
      const res = await fetch("/api/season-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tmdbId, season, ...body }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Enregistrement impossible.");
      if ("stars" in body) {
        schedule();
        // Noter une saison marque ses épisodes comme vus côté serveur : on recharge la liste.
        if (body.stars != null) void loadSeen(true);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function rate(s: SeasonRatingRow, stars: number) {
    const previous = ratingOf(s);
    setRatings((prev) => ({ ...prev, [s.number]: stars * 2 }));
    await save(s.number, { stars });
    // En cas d'erreur, on revient à l'ancienne valeur au prochain rendu serveur.
    if (previous === null) setRatings((prev) => ({ ...prev, [s.number]: prev[s.number] ?? previous }));
  }

  async function clearRating(s: SeasonRatingRow) {
    setRatings((prev) => ({ ...prev, [s.number]: null }));
    await save(s.number, { stars: null });
  }

  async function changeDate(s: SeasonRatingRow, date: string) {
    const previous = dateOf(s);
    setDates((prev) => ({ ...prev, [s.number]: date }));
    await save(s.number, { date: date || null });
    if (!date) setDates((prev) => ({ ...prev, [s.number]: previous }));
  }

  if (!seasons.length) return null;

  return (
    <section aria-labelledby="saisons">
      <h2 id="saisons" className="label text-faint">
        Saisons
      </h2>
      <p className="mt-1 text-[11px] text-faint">
        Note chaque saison et indique le jour où tu l&apos;as finie. La note de {title} est la moyenne des saisons notées.
      </p>
      <ul className="mt-3 divide-y divide-line-soft rounded-card border border-line bg-panel">
        {seasons.map((s) => {
          const rating = ratingOf(s);
          const isBusy = busy === s.number;
          const isOpen = openSeason === s.number;
          const episodes = episodesBySeason[s.number];
          const loadingEpisodes = episodesLoading === s.number;
          const episodeError = episodesError[s.number];
          const seenCount = episodes ? episodes.filter((ep) => seen[`${s.number}:${ep.number}`]).length : 0;
          const allSeen = Boolean(episodes && episodes.length > 0 && seenCount === episodes.length);
          const isSeasonBusy = seasonBusy === s.number;
          return (
            <li key={s.number}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <button
                  type="button"
                  onClick={() => void toggleSeason(s.number)}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Masquer" : "Voir"} les épisodes de la saison ${s.number} de ${title}`}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={`h-3.5 w-3.5 shrink-0 text-faint transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                  <span className="min-w-0">
                    <span className="block font-display text-[16px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent">
                      Saison {s.number}
                    </span>
                    {(s.upcoming || s.year != null || s.episodes != null) && (
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {s.upcoming ? (
                          <span className="text-[11px] font-medium text-accent">
                            {s.airDate ? `Sortie le ${formatReleaseDate(s.airDate)}` : "Date de sortie à venir"}
                          </span>
                        ) : (
                          s.year != null && <span className="label text-faint">{s.year}</span>
                        )}
                        {s.episodes != null && (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-line-soft bg-inset px-2 py-1 text-[11px] font-medium tabular-nums leading-none text-muted">
                            <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 shrink-0 opacity-70" fill="currentColor" aria-hidden="true">
                              <path d="M5 2.5l8 5.5-8 5.5v-11z" />
                            </svg>
                            {s.episodes} épisode{s.episodes > 1 ? "s" : ""}
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                </button>
                {!s.upcoming && (
                  <>
                    <span className="flex items-center gap-1">
                      <StarPicker
                        value={(rating ?? 0) / 2}
                        disabled={isBusy}
                        onSelect={(n) => void rate(s, n)}
                        label={`Note de la saison ${s.number} de ${title}`}
                        size="sm"
                      />
                      {rating != null && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void clearRating(s)}
                          aria-label={`Retirer la note de la saison ${s.number} de ${title}`}
                          title="Retirer la note"
                          className="rounded-full px-1.5 py-0.5 text-[11px] text-faint transition-colors duration-200 hover:text-accent-2 disabled:opacity-50"
                        >
                          ×
                        </button>
                      )}
                    </span>
                    <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
                      <span aria-hidden="true">Finie le</span>
                      <input
                        type="date"
                        value={dateOf(s)}
                        disabled={isBusy}
                        onChange={(e) => void changeDate(s, e.target.value)}
                        aria-label={`Jour de fin de la saison ${s.number} de ${title}`}
                        className="rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
                      />
                    </label>
                  </>
                )}
              </div>
              {isOpen && (
                <div className="border-t border-line-soft bg-inset/40 px-3 py-3 sm:px-4">
                  {loadingEpisodes && (
                    <p className="animate-pulse text-[11px] text-faint" role="status">
                      Chargement des épisodes…
                    </p>
                  )}
                  {episodeError && (
                    <p className="text-[11px] text-accent-2" role="alert">
                      {episodeError}
                    </p>
                  )}
                  {!loadingEpisodes && !episodeError && episodes && episodes.length === 0 && (
                    <p className="text-[11px] text-faint">Aucun épisode connu pour cette saison.</p>
                  )}
                  {!loadingEpisodes && episodes && episodes.length > 0 && (
                    <>
                      {seenLoaded && (
                      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <p className="shrink-0 text-[11px] text-muted">
                          <span className="tabular-nums text-fg">{seenCount}</span> / {episodes.length} épisode
                          {episodes.length > 1 ? "s" : ""} vu
                          {episodes.length > 1 ? "s" : ""}
                        </p>
                        <div
                          className="h-1 min-w-[48px] flex-1 overflow-hidden rounded-full bg-track"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={episodes.length}
                          aria-valuenow={seenCount}
                          aria-label={`Épisodes vus de la saison ${s.number}`}
                        >
                          <div
                            className="h-full rounded-full bg-accent transition-[width] duration-300"
                            style={{ width: `${Math.round((seenCount / episodes.length) * 100)}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isSeasonBusy}
                          onClick={() => void toggleAll(s.number, episodes, !allSeen)}
                          aria-label={`${allSeen ? "Retirer la marque « vu » de tous les épisodes" : "Marquer tous les épisodes comme vus"} de la saison ${s.number} de ${title}`}
                          className="shrink-0 rounded-full border border-line bg-panel px-2.5 py-1 text-[11px] text-muted transition-colors duration-200 hover:border-accent hover:text-fg disabled:cursor-default disabled:opacity-60"
                        >
                          {isSeasonBusy ? "Enregistrement…" : allSeen ? "Tout démarquer" : "Tout marquer comme vus"}
                        </button>
                      </div>
                      )}
                      <ol className="space-y-2">
                        {episodes.map((ep) => {
                          const future = ep.airDate ? ep.airDate > new Date().toISOString().slice(0, 10) : false;
                          const seenKey = `${s.number}:${ep.number}`;
                          const isSeen = Boolean(seen[seenKey]);
                          return (
                            <li
                              key={ep.number}
                              className={`group flex items-start gap-3 rounded-card border px-2.5 py-2.5 transition-colors duration-200 sm:gap-3.5 sm:px-3 ${isSeen ? "border-line-soft bg-panel/40" : "border-line bg-panel hover:border-line-strong"}`}
                            >
                              {ep.still && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={ep.still}
                                  alt=""
                                  loading="lazy"
                                  className={`aspect-video w-[72px] shrink-0 rounded-[6px] border border-line object-cover transition-opacity duration-200 sm:w-[116px] ${isSeen ? "opacity-50" : ""}`}
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-snug">
                                  <span className="label shrink-0 rounded-[4px] bg-raised px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
                                    E{ep.number}
                                  </span>
                                  <span className={`min-w-0 text-[13px] font-medium ${isSeen ? "text-muted" : "text-fg"}`}>
                                    {ep.name}
                                  </span>
                                </p>
                                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                                  {ep.airDate && (
                                    <span className="tabular-nums">
                                      {future ? `Sortie le ${formatReleaseDate(ep.airDate)}` : formatReleaseDate(ep.airDate)}
                                    </span>
                                  )}
                                  {ep.runtime != null && (
                                    <>
                                      {ep.airDate && <span aria-hidden="true" className="text-faint">·</span>}
                                      <span>{ep.runtime} min</span>
                                    </>
                                  )}
                                  {ep.voteCount > 0 && (
                                    <>
                                      {(ep.airDate || ep.runtime != null) && (
                                        <span aria-hidden="true" className="text-faint">·</span>
                                      )}
                                      <span className="tabular-nums text-faint">
                                        TMDB {ep.voteAverage.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/10
                                      </span>
                                    </>
                                  )}
                                </p>
                                {ep.overview && (
                                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-faint">{ep.overview}</p>
                                )}
                              </div>
                              <label
                                className={`group/vu flex shrink-0 cursor-pointer items-center gap-2 self-start ${seenBusy === seenKey ? "opacity-60" : ""}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSeen}
                                  disabled={seenBusy === seenKey}
                                  onChange={() => void toggleSeen(s.number, ep.number)}
                                  aria-label={`Épisode ${ep.number} vu (saison ${s.number} de ${title})`}
                                  className="peer sr-only"
                                />
                                <span
                                  aria-hidden="true"
                                  className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all duration-200 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${isSeen ? "scale-105 border-transparent bg-accent text-night shadow-[0_0_0_3px_var(--color-accent-soft)]" : "border-line-strong bg-night text-transparent group-hover/vu:border-accent group-hover/vu:bg-accent-soft"}`}
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    className={`h-3.5 w-3.5 transition-transform duration-200 ${isSeen ? "scale-100" : "scale-50"}`}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                                  </svg>
                                </span>
                                <span
                                  className={`text-[10px] font-medium uppercase tracking-wider transition-colors duration-200 ${isSeen ? "text-accent" : "text-faint group-hover/vu:text-fg"}`}
                                >
                                  Vu
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ol>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {syncing && (
        <p className="mt-2 text-[11px] text-faint" role="status">
          {SYNC_LABEL}
        </p>
      )}
      {error && (
        <p className="mt-2 text-[11px] text-accent-2" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
