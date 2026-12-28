import type { Metadata } from "next";
import { AgendaList } from "@/components/agenda-list";
import { AgendaSeasonList } from "@/components/agenda-season-list";
import { StreakCard } from "@/components/streak-card";
import { DiaryImport } from "@/components/diary-import";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import {
  cinemaStats,
  cinemaStreak,
  groupByWatchDay,
  groupByWatchWeek,
  seriesStreak,
  type AgendaSeason,
  type AgendaWeek,
  type CinemaStreak,
} from "@/lib/agenda";
import { db } from "@/lib/db";
import { loadProfile } from "@/lib/results";
import type { MediaKind } from "@/lib/types";

export const metadata: Metadata = { title: "Agenda" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

function parseKind(value: string | string[] | undefined): MediaKind {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "tv" || v === "series" ? "tv" : "film";
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const isFilm = kind === "film";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;

  const entries = profile.entries;
  const currentYear = new Date().getFullYear();
  let streak: CinemaStreak | null = isFilm ? cinemaStreak(entries) : null;
  let footnote: string | undefined;
  if (isFilm) {
    const cinemas = cinemaStats(entries);
    const year = cinemas.years.find((y) => y.year === currentYear);
    if (year) {
      footnote = `En ${currentYear} : ${year.seances} séance${year.seances > 1 ? "s" : ""} · ${year.films} film${year.films > 1 ? "s" : ""} différent${year.films > 1 ? "s" : ""}`;
      if (cinemas.undated > 0) {
        footnote += ` · ${cinemas.undated} film${cinemas.undated > 1 ? "s" : ""} au cinéma sans date`;
      }
    }
  }
  // Films : un groupe par jour. Séries : un groupe par semaine (lundi → dimanche), une ligne par saison datée.
  // Films : dans un jour, le dernier film saisi en haut et le premier saisi en bas
  // (les identifiants cuid augmentent avec l'ordre de création des entrées).
  let filmDays = isFilm ? groupByWatchDay(entries) : [];
  if (isFilm) {
    const rows = await db.entry
      .findMany({ where: { profileId: profile.id }, orderBy: { id: "desc" } })
      .catch(() => null);
    if (rows?.length) {
      const byId = new Map(entries.map((e) => [e.tmdbId, e]));
      const ordered = rows
        .map((r) => byId.get(r.tmdbId))
        .filter((e): e is (typeof entries)[number] => Boolean(e));
      if (ordered.length) filmDays = groupByWatchDay(ordered);
    }
  }
  const allDays = filmDays;
  let allWeeks: AgendaWeek<AgendaSeason>[] = [];
  if (!isFilm) {
    const rows = await db.seasonEntry.findMany({
      where: { profileId: profile.id, watchedAt: { not: null } },
      select: { tmdbId: true, season: true, rating: true, watchedAt: true },
    });
    const byId = new Map(entries.map((e) => [e.tmdbId, e]));
    const seasons: AgendaSeason[] = [];
    for (const row of rows) {
      const entry = byId.get(row.tmdbId);
      if (!entry) continue;
      seasons.push({
        tmdbId: row.tmdbId,
        title: entry.title,
        year: entry.year,
        poster: entry.poster,
        season: row.season,
        rating: row.rating,
        watchedAt: row.watchedAt,
      });
    }
    allWeeks = groupByWatchWeek(seasons);
    // On ne compte que les saisons des séries de l'historique (celles visibles dans l'agenda).
    streak = seriesStreak(seasons);
    const yearSeasons = seasons.filter((s) => (s.watchedAt ?? "").slice(0, 4) === String(currentYear));
    if (yearSeasons.length > 0) {
      const seriesCount = new Set(yearSeasons.map((r) => r.tmdbId)).size;
      footnote = `En ${currentYear} : ${yearSeasons.length} saison${yearSeasons.length > 1 ? "s" : ""} vue${yearSeasons.length > 1 ? "s" : ""} · ${seriesCount} série${seriesCount > 1 ? "s" : ""}`;
    }
  }

  const empty = isFilm ? allDays.length === 0 : allWeeks.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-3 sm:pt-10">
      <div className="mb-4 sm:mb-6">
        <SpaceNav kind={kind} active="agenda" />
      </div>

      <h1 className="sr-only">Agenda</h1>

      {streak && <StreakCard kind={kind} streak={streak} footnote={footnote} className="mt-6" />}

      {!empty && (
        <div className="mt-8">
          {isFilm ? (
            <AgendaList days={allDays} kind={kind} />
          ) : (
            <AgendaSeasonList weeks={allWeeks} />
          )}
        </div>
      )}

      {empty && (
        <p className="mt-8 max-w-xl text-sm text-muted">
          {isFilm
            ? "Ouvre la fiche d'un film vu pour lui donner un jour de visionnage. Il apparaîtra ensuite dans l'agenda."
            : "Ouvre la fiche d'une série vue pour noter et dater ses saisons (Finie le). Elles apparaîtront ensuite dans l'agenda."}
        </p>
      )}

      {isFilm && <DiaryImport />}
    </main>
  );
}
