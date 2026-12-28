"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Poster } from "./poster";
import { StarPicker } from "./star-picker";
import { FavoriteButton } from "./favorite-button";
import { CinemaButton } from "./cinema-button";
import {
  AgendaToolbar,
  DEFAULT_AGENDA_FILTERS,
  type AgendaFilters,
} from "./agenda-toolbar";
import {
  agendaYearOptions,
  filterAgenda,
  formatWatchDay,
  groupByWatchDay,
  sortAgenda,
  watchDateKey,
  type AgendaDay,
  type AgendaEntry,
} from "@/lib/agenda";
import { SYNC_LABEL, useRecommendationsSync } from "@/lib/rating-sync";
import type { MediaKind } from "@/lib/types";

type Row = AgendaEntry;

const PAGE_SIZE = 10;

/** Liste des titres vus, jour par jour, avec la note et la date modifiables pour chaque titre. */
export function AgendaList({ days: allDays, kind }: { days: AgendaDay<Row>[]; kind: MediaKind }) {
  const router = useRouter();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filters, setFilters] = useState<AgendaFilters>(DEFAULT_AGENDA_FILTERS);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const isFilm = kind === "film";
  const base = isFilm ? "/films" : "/series";
  const [dates, setDates] = useState<Record<number, string>>({});
  const [ratings, setRatings] = useState<Record<number, number | null>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { syncing, schedule } = useRecommendationsSync(kind);

  const dateOf = (entry: Row) => dates[entry.tmdbId] ?? watchDateKey(entry.watchedAt) ?? "";
  const ratingOf = (entry: Row) => (ratings[entry.tmdbId] !== undefined ? ratings[entry.tmdbId] : entry.rating);

  // Titres avec la date et la note en cours (y compris les changements pas encore rechargés).
  const merged: Row[] = allDays.flatMap((d) =>
    d.entries.map((e) => ({ ...e, watchedAt: dateOf(e) || null, rating: ratingOf(e) })),
  );
  const years = agendaYearOptions(merged);
  const filtered = filterAgenda(merged, filters);
  const byDate = filters.sort === "date-desc" || filters.sort === "date-asc";
  const groupedDays = byDate ? groupByWatchDay(filtered) : [];
  const orderedDays = filters.sort === "date-asc" ? [...groupedDays].reverse() : groupedDays;
  const flatRows = byDate ? [] : sortAgenda(filtered, filters.sort);
  const total = byDate ? orderedDays.length : flatRows.length;
  const hasMore = visible < total;

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible((v) => Math.min(v + PAGE_SIZE, total));
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, total, visible]);

  async function changeDate(entry: Row, date: string) {
    const previous = dateOf(entry);
    setBusyId(entry.tmdbId);
    setError(null);
    setDates((prev) => ({ ...prev, [entry.tmdbId]: date }));
    try {
      const res = await fetch("/api/entry-date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: entry.tmdbId, date: date || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Date impossible à enregistrer.");
      router.refresh();
    } catch (err) {
      setDates((prev) => ({ ...prev, [entry.tmdbId]: previous }));
      setError(err instanceof Error ? err.message : "Date impossible à enregistrer.");
    } finally {
      setBusyId(null);
    }
  }

  async function rate(entry: Row, stars: number) {
    const previous = ratingOf(entry);
    setBusyId(entry.tmdbId);
    setError(null);
    setRatings((prev) => ({ ...prev, [entry.tmdbId]: stars * 2 }));
    try {
      const res = await fetch("/api/entry-rating", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, tmdbId: entry.tmdbId, stars }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Note impossible à enregistrer.");
      schedule();
      router.refresh();
    } catch (err) {
      setRatings((prev) => ({ ...prev, [entry.tmdbId]: previous }));
      setError(err instanceof Error ? err.message : "Note impossible à enregistrer.");
    } finally {
      setBusyId(null);
    }
  }

  function renderRow(entry: Row) {
    const rating = ratingOf(entry);
    return (
      <li
        key={entry.tmdbId}
        className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:flex-nowrap sm:py-3"
      >
        <Link
          href={`${base}/${entry.tmdbId}`}
          className="flex min-w-0 flex-1 items-center gap-3"
          aria-label={`Voir la fiche de ${entry.title}`}
        >
          <span className="block w-12 shrink-0 overflow-hidden rounded-[4px] border border-line bg-raised">
            <span className="block aspect-[2/3]">
              <Poster
                title={entry.title}
                poster={entry.poster}
                kindLabel={isFilm ? "Film" : "Série"}
                year={entry.year}
                tmdbId={entry.tmdbId}
                kind={kind}
              />
            </span>
          </span>
          <span className="min-w-0">
            <span className="line-clamp-2 font-display text-[15px] uppercase leading-tight text-fg transition-colors duration-200 hover:text-accent sm:line-clamp-1">
              {entry.title}
            </span>
            <span className="label mt-1 block text-faint">{entry.year ?? "—"}</span>
            {isFilm && entry.cinema && entry.cinemaNote && (
              <span className="mt-1 line-clamp-2 block max-w-[36ch] text-[11px] italic leading-snug text-muted">
                « {entry.cinemaNote} »
              </span>
            )}
          </span>
        </Link>
        <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-2 sm:w-auto sm:shrink-0 sm:flex-wrap sm:justify-end sm:gap-x-3 sm:pl-0">
          {isFilm && (
            <CinemaButton
              kind={kind}
              tmdbId={entry.tmdbId}
              initialCinema={Boolean(entry.cinema)}
              className="order-2 sm:order-none"
            />
          )}
          <FavoriteButton
            kind={kind}
            tmdbId={entry.tmdbId}
            initialFavorite={Boolean(entry.favorite)}
            compact
            className="order-3 sm:order-none"
          />
          <StarPicker
            value={(rating ?? 0) / 2}
            disabled={busyId === entry.tmdbId}
            onSelect={(n) => void rate(entry, n)}
            label={`Changer la note de ${entry.title}`}
            size="md"
            className="agenda-stars order-1 sm:order-none"
          />
          <label className="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted sm:flex">
            <span aria-hidden="true">Vu le</span>
            <input
              type="date"
              value={dateOf(entry)}
              disabled={busyId === entry.tmdbId}
              onChange={(e) => void changeDate(entry, e.target.value)}
              aria-label={`Jour de visionnage de ${entry.title}`}
              className="rounded-[4px] border border-line bg-inset px-2 py-1.5 text-xs tabular-nums text-fg disabled:opacity-60"
            />
          </label>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      <AgendaToolbar
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          setVisible(PAGE_SIZE);
        }}
        years={years}
        count={filtered.length}
        kind={kind}
      />
      {error && (
        <p className="rounded-card border border-accent-2/40 bg-accent-2/10 px-3 py-2 text-xs text-accent-2" role="alert">
          {error}
        </p>
      )}
      {syncing && (
        <p className="text-xs text-muted" role="status">
          {SYNC_LABEL}
        </p>
      )}
      {byDate
        ? orderedDays.slice(0, visible).map((day) => (
            <section key={day.date} className="overflow-hidden rounded-panel border border-line bg-panel">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-inset px-4 py-2.5 sm:py-3">
                <h2 className="font-display text-[15px] uppercase leading-none tracking-wide text-fg sm:text-base sm:text-muted">
                  {formatWatchDay(day.date)}
                </h2>
                <span className="chip px-2.5 py-1 text-[10px] text-muted">
                  {day.entries.length} film{day.entries.length > 1 ? "s" : ""}
                </span>
              </div>
              <ul className="divide-y divide-line-soft">{day.entries.map(renderRow)}</ul>
            </section>
          ))
        : flatRows.length > 0 && (
            <section className="overflow-hidden rounded-panel border border-line bg-panel">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-inset px-4 py-2.5 sm:py-3">
                <h2 className="font-display text-[15px] uppercase leading-none tracking-wide text-muted sm:text-base">
                  Classement par note
                </h2>
                <span className="chip px-2.5 py-1 text-[10px] text-muted">
                  {flatRows.length} film{flatRows.length > 1 ? "s" : ""}
                </span>
              </div>
              <ul className="divide-y divide-line-soft">{flatRows.slice(0, visible).map(renderRow)}</ul>
            </section>
          )}
      {filtered.length === 0 && (
        <p className="text-sm text-muted">Aucun film ne correspond à ces filtres.</p>
      )}
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-4">
          <button
            type="button"
            onClick={() => setVisible((v) => Math.min(v + PAGE_SIZE, total))}
            className="chip px-4 py-2 text-[12px]"
          >
            Afficher plus
          </button>
        </div>
      )}
    </div>
  );
}
