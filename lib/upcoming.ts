import { db } from "./db";
import { loadSeriesProgress } from "./series-progress-data";
import { todayParis } from "./series-progress";
import { getTitle, hasTmdbKey } from "./tmdb";
import type { EnrichedTitle, ProfileView } from "./types";

/** Prochaine saison à sortir d'une série, avec sa date de début. */
export type UpcomingSeasonItem = {
  entry: EnrichedTitle;
  season: number;
  airDate: string;
};

export type UpcomingGroups = {
  vus: UpcomingSeasonItem[];
  enCours: UpcomingSeasonItem[];
  arret: UpcomingSeasonItem[];
};

const DAY_MS = 1000 * 60 * 60 * 24;
/** Statuts TMDB d'une série encore en cours : à revérifier chaque jour. */
const ACTIVE_STATUS = new Set(["Returning Series", "In Production", "Planned", "Pilot"]);
/** Séries terminées ou annulées : revérifiées une fois par mois seulement. */
const ENDED_REFRESH_MS = 30 * DAY_MS;

type Schedule = { status: string | null; nextSeason: number | null; nextAirDate: string | null };

function isStale(row: { status: string | null; updatedAt: Date }, now: number): boolean {
  const age = now - row.updatedAt.getTime();
  return age > (ACTIVE_STATUS.has(row.status ?? "") ? DAY_MS : ENDED_REFRESH_MS);
}

/**
 * Prochaines saisons non encore diffusées, regroupées par page du compte :
 * séries vues, séries en cours et séries à l'arrêt.
 *
 * Les dates sont gardées en base (table SeriesSchedule) : la page lit une seule
 * requête et n'interroge TMDB que pour les séries jamais vérifiées ou dont la
 * date peut avoir changé (séries en cours : une fois par jour).
 */
export async function loadUpcoming(profile: ProfileView, today?: string): Promise<UpcomingGroups> {
  const empty: UpcomingGroups = { vus: [], enCours: [], arret: [] };
  if (profile.kind !== "tv" || !hasTmdbKey()) return empty;
  const day = today ?? todayParis();
  const { items, stopped, inProgressIds } = await loadSeriesProgress(profile, day);
  const vusEntries = profile.entries.filter((e) => !inProgressIds.has(e.tmdbId));
  const enCoursEntries = items.map((i) => i.entry);
  const arretEntries = stopped.map((i) => i.entry);
  const ids = [
    ...new Set([
      ...vusEntries.map((e) => e.tmdbId),
      ...enCoursEntries.map((e) => e.tmdbId),
      ...arretEntries.map((e) => e.tmdbId),
    ]),
  ];
  if (ids.length === 0) return empty;

  const rows = await db.seriesSchedule
    .findMany({ where: { tmdbId: { in: ids } } })
    .catch(() => [] as { tmdbId: number; status: string | null; nextSeason: number | null; nextAirDate: string | null; updatedAt: Date }[]);
  const byId = new Map<number, Schedule>(rows.map((r) => [r.tmdbId, r]));
  const now = Date.now();
  const toCheck = ids.filter((id) => {
    const row = rows.find((r) => r.tmdbId === id);
    return !row || isStale(row, now);
  });

  // Vérification TMDB par lots, puis enregistrement en base.
  for (let i = 0; i < toCheck.length; i += 16) {
    const chunk = toCheck.slice(i, i + 16);
    const details = await Promise.all(chunk.map((id) => getTitle("tv", id).catch(() => null)));
    const fresh: { tmdbId: number; schedule: Schedule }[] = [];
    details.forEach((detail, index) => {
      if (!detail) return;
      const next = detail.seasonList
        .filter((s) => s.number >= 1 && s.airDate != null && s.airDate > day)
        .sort((a, b) => a.number - b.number)[0];
      fresh.push({
        tmdbId: chunk[index],
        schedule: {
          status: detail.status ?? null,
          nextSeason: next?.number ?? null,
          nextAirDate: next?.airDate ?? null,
        },
      });
    });
    if (fresh.length === 0) continue;
    await db
      .$transaction(
        fresh.map(({ tmdbId, schedule }) =>
          db.seriesSchedule.upsert({
            where: { tmdbId },
            create: { tmdbId, ...schedule },
            update: schedule,
          }),
        ),
      )
      .catch((err) => console.error("[upcoming] cache", err));
    for (const { tmdbId, schedule } of fresh) byId.set(tmdbId, schedule);
  }

  const build = (entries: EnrichedTitle[]): UpcomingSeasonItem[] =>
    entries
      .map((entry) => {
        const row = byId.get(entry.tmdbId);
        if (!row || row.nextSeason == null || !row.nextAirDate || row.nextAirDate <= day) return null;
        return { entry, season: row.nextSeason, airDate: row.nextAirDate };
      })
      .filter((x): x is UpcomingSeasonItem => x != null)
      .sort((a, b) => a.airDate.localeCompare(b.airDate) || a.entry.title.localeCompare(b.entry.title, "fr"));

  return { vus: build(vusEntries), enCours: build(enCoursEntries), arret: build(arretEntries) };
}
