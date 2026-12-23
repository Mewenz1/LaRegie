import type { Metadata } from "next";
import Link from "next/link";
import { AgendaList } from "@/components/agenda-list";
import { AgendaSeasonList } from "@/components/agenda-season-list";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import { groupByWatchDay, groupByWatchWeek, type AgendaSeason, type AgendaWeek } from "@/lib/agenda";
import { db } from "@/lib/db";
import { profileOwnerName } from "@/lib/profile";
import { getViewer } from "@/lib/owner";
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
  const viewer = await getViewer();
  const accountName = viewer?.kind === "account" ? viewer.displayName ?? null : null;

  const entries = profile.entries;
  // Films : un groupe par jour. Séries : un groupe par semaine (lundi → dimanche), une ligne par saison datée.
  // Films : dans un jour, l'ordre de saisie (ordre de création des entrées).
  let filmDays = isFilm ? groupByWatchDay(entries) : [];
  if (isFilm) {
    const rows = await db.entry
      .findMany({ where: { profileId: profile.id }, orderBy: { id: "asc" } })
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
  }

  const empty = isFilm ? allDays.length === 0 : allWeeks.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
      <div className="mb-6">
        <SpaceNav kind={kind} active="agenda" />
      </div>

      <nav aria-label="Fil d'Ariane" className="text-xs text-faint">
        <Link href={isFilm ? "/films" : "/series"} className="transition-colors duration-200 hover:text-accent">
          ← Recommandations {isFilm ? "films" : "séries"}
        </Link>
      </nav>

      <header className="mt-6">
        <h1 className="label text-accent">Agenda · {profileOwnerName(profile, kind, accountName)}</h1>
      </header>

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
    </main>
  );
}
