import type { Metadata } from "next";
import Link from "next/link";
import { AgendaList } from "@/components/agenda-list";
import { AgendaSeasonList } from "@/components/agenda-season-list";
import { NoProfile } from "@/components/empty-state";
import { SpaceNav } from "@/components/space-nav";
import {
  formatWatchMonth,
  groupByWatchDay,
  groupByWatchWeek,
  monthKeyOf,
  monthsOf,
  monthsOfWeeks,
  weekInMonth,
  type AgendaSeason,
  type AgendaWeek,
} from "@/lib/agenda";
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

function agendaHref(kind: MediaKind, month: string) {
  const params = new URLSearchParams();
  if (kind === "tv") params.set("type", "tv");
  params.set("mois", month);
  return `/agenda?${params.toString()}`;
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const kind = parseKind(sp.type);
  const isFilm = kind === "film";
  const noun = isFilm ? "film" : "saison";

  const profile = await loadProfile(kind);
  if (!profile) return <NoProfile kind={kind} />;
  const viewer = await getViewer();
  const accountName = viewer?.kind === "account" ? viewer.displayName ?? null : null;

  const entries = profile.entries;
  const allDays = isFilm ? groupByWatchDay(entries) : [];
  // Séries : une ligne par saison datée, regroupée par semaine (lundi → dimanche).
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

  const months = isFilm ? monthsOf(allDays) : monthsOfWeeks(allWeeks);
  const wantedRaw = Array.isArray(sp.mois) ? sp.mois[0] : sp.mois;
  const wanted = wantedRaw && months.includes(wantedRaw) ? wantedRaw : months[0] ?? null;
  const days = isFilm && wanted ? allDays.filter((d) => monthKeyOf(d.date) === wanted) : [];
  const weeks = !isFilm && wanted ? allWeeks.filter((w) => weekInMonth(w.start, w.end, wanted)) : [];
  const monthCount = isFilm
    ? days.reduce((acc, d) => acc + d.entries.length, 0)
    : weeks.reduce((acc, w) => acc + w.entries.length, 0);
  const monthIndex = wanted ? months.indexOf(wanted) : -1;
  const newer = monthIndex > 0 ? months[monthIndex - 1] : null;
  const older = monthIndex >= 0 && monthIndex < months.length - 1 ? months[monthIndex + 1] : null;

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

      {wanted && (
        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl uppercase leading-none sm:text-3xl">
              {formatWatchMonth(wanted)}
              <span className="label ml-3 text-faint">
                {monthCount.toLocaleString("fr-FR")} {noun}
                {monthCount > 1 ? "s" : ""}
              </span>
            </h2>
            <nav className="flex gap-1.5" aria-label="Changer de mois">
              {newer ? (
                <Link href={agendaHref(kind, newer)} className="chip px-3 py-1.5 text-[11px]">
                  ← {formatWatchMonth(newer)}
                </Link>
              ) : (
                <span className="chip px-3 py-1.5 text-[11px] opacity-40">← Mois plus récent</span>
              )}
              {older ? (
                <Link href={agendaHref(kind, older)} className="chip px-3 py-1.5 text-[11px]">
                  {formatWatchMonth(older)} →
                </Link>
              ) : (
                <span className="chip px-3 py-1.5 text-[11px] opacity-40">Mois plus ancien →</span>
              )}
            </nav>
          </div>

          {months.length > 1 && (
            <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Mois avec des titres vus">
              {months.map((m) => (
                <Link
                  key={m}
                  href={agendaHref(kind, m)}
                  aria-current={m === wanted ? "page" : undefined}
                  className={`px-3 py-1.5 text-[11px] transition-colors duration-200 ${
                    m === wanted ? "chip chip-active" : "chip"
                  }`}
                >
                  {formatWatchMonth(m)}
                </Link>
              ))}
            </nav>
          )}

          <div className="mt-6">
            {isFilm ? (
              <AgendaList key={wanted} days={days} kind={kind} />
            ) : (
              <AgendaSeasonList key={wanted} weeks={weeks} />
            )}
          </div>
        </div>
      )}

      {!wanted && (
        <p className="mt-8 max-w-xl text-sm text-muted">
          {isFilm
            ? "Ouvre la fiche d'un film vu pour lui donner un jour de visionnage. Il apparaîtra ensuite dans l'agenda."
            : "Ouvre la fiche d'une série vue pour noter et dater ses saisons (Finie le). Elles apparaîtront ensuite dans l'agenda."}
        </p>
      )}
    </main>
  );
}
